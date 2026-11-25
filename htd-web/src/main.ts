import { applyTokens } from './tokens';
import { bootApp } from './app';

applyTokens();
bootApp(document.getElementById('app')!);
