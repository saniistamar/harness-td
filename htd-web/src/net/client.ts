// The SpacetimeDB client: one connection through the same-origin /stdb/
// prefix (the frontman proxies exactly the audited SDK routes), all six
// public tables subscribed, reducer calls with refusal surfacing.
//
// NOTE the trailing slash on the prefix: withUri joins relative segments,
// and WHATWG resolution drops the last segment without the slash — the
// request would land on /v1/... outside the mount (research F11).

import { DbConnection, tables } from '../module_bindings';
import type { EventContext, ErrorContext, SubscriptionEventContext } from '../module_bindings';
import type { Beam, Enemy, Module, Projectile, WaveState, World } from '../module_bindings/types';

/** Deploy-time knob: the setup script publishes the database and bakes
 *  the matching name into the build (VITE_DB_NAME). The default matches
 *  the setup script's published name. */
export const DB_NAME = (import.meta.env.VITE_DB_NAME as string | undefined) ?? 'htd';

export interface ClientHooks {
  onConnected(identityHex: string): void;
  onDisconnected(reason: string): void;
  /** Subscription (re)applied — the resume beat fires here. */
  onApplied(ctx: SubscriptionEventContext): void;
  onSubscriptionError(ctx: ErrorContext): void;
  onWorld(w: World, ctx: EventContext): void;
  onWaveState(ws: WaveState, ctx: EventContext): void;
  onModuleUpserted(m: Module, ctx: EventContext): void;
  onModuleDeleted(m: Module, ctx: EventContext): void;
  onEnemyUpserted(e: Enemy, ctx: EventContext): void;
  onEnemyDeleted(e: Enemy, ctx: EventContext): void;
  onProjectileUpserted(p: Projectile, ctx: EventContext): void;
  onProjectileDeleted(p: Projectile, ctx: EventContext): void;
  onBeamInserted(b: Beam, ctx: EventContext): void;
  onBeamDeleted(b: Beam, ctx: EventContext): void;
}

export function connectionUri(): string {
  if (typeof location === 'undefined') return 'http://localhost:8080/stdb/';
  return new URL('/stdb/', location.origin).href;
}

export function connect(hooks: ClientHooks): DbConnection {
  const conn = DbConnection.builder()
    .withUri(connectionUri())
    .withDatabaseName(DB_NAME)
    .withAutomaticReconnect()
    .onConnect((_c, identity) => {
      hooks.onConnected(identity.toHexString());
    })
    .onAutomaticReconnect((_c, identity) => {
      // Successful automatic reconnects fire here instead of onConnect
      // (SDK contract) — same hook: the conn chip returns to connected.
      hooks.onConnected(identity.toHexString());
    })
    .onDisconnect((_c, err) => {
      hooks.onDisconnected(err?.message ?? 'connection closed');
    })
    .onConnectError((_c, err) => {
      hooks.onDisconnected(`connect failed: ${err}`);
    })
    .build();

  const db = conn.db;
  db.worlds.onInsert((ctx, row) => hooks.onWorld(row, ctx));
  db.worlds.onUpdate((ctx, _old, row) => hooks.onWorld(row, ctx));
  db.waveStates.onInsert((ctx, row) => hooks.onWaveState(row, ctx));
  db.waveStates.onUpdate((ctx, _old, row) => hooks.onWaveState(row, ctx));
  db.modules.onInsert((ctx, row) => hooks.onModuleUpserted(row, ctx));
  db.modules.onUpdate((ctx, _old, row) => hooks.onModuleUpserted(row, ctx));
  db.modules.onDelete((ctx, row) => hooks.onModuleDeleted(row, ctx));
  db.enemies.onInsert((ctx, row) => hooks.onEnemyUpserted(row, ctx));
  db.enemies.onUpdate((ctx, _old, row) => hooks.onEnemyUpserted(row, ctx));
  db.enemies.onDelete((ctx, row) => hooks.onEnemyDeleted(row, ctx));
  db.projectiles.onInsert((ctx, row) => hooks.onProjectileUpserted(row, ctx));
  db.projectiles.onUpdate((ctx, _old, row) => hooks.onProjectileUpserted(row, ctx));
  db.projectiles.onDelete((ctx, row) => hooks.onProjectileDeleted(row, ctx));
  db.beams.onInsert((ctx, row) => hooks.onBeamInserted(row, ctx));
  db.beams.onDelete((ctx, row) => hooks.onBeamDeleted(row, ctx));

  conn.subscriptionBuilder()
    .onApplied((ctx) => hooks.onApplied(ctx))
    .onError((ctx) => hooks.onSubscriptionError(ctx))
    .subscribe([
      tables.worlds,
      tables.waveStates,
      tables.modules,
      tables.enemies,
      tables.projectiles,
      tables.beams,
    ]);

  return conn;
}

export interface Api {
  /** Validate-and-stage a program; resolves on accept, rejects with the
   * server's refusal string (`CODE: text (node id); ...`). */
  pushProgram(moduleId: number, programJson: string): Promise<void>;
  placeModule(x: number, y: number): Promise<void>;
  removeModule(moduleId: number): Promise<void>;
  resetWorld(): Promise<void>;
}

export function api(conn: DbConnection): Api {
  return {
    pushProgram: (moduleId, programJson) => conn.reducers.pushProgram({ moduleId, programJson }) as Promise<void>,
    placeModule: (x, y) => conn.reducers.placeModule({ x, y }) as Promise<void>,
    removeModule: (moduleId) => conn.reducers.removeModule({ moduleId }) as Promise<void>,
    resetWorld: () => conn.reducers.resetWorld({}) as Promise<void>,
  };
}
