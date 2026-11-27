import { kickerStyle, ledeStyle, plateStyle } from '../theme';

type StepProps = {
  n: string;
  title: string;
  detail: string;
};

export default function Step({ n, title, detail }: StepProps) {
  return (
    <div style={{ ...plateStyle, width: 370, height: 220, padding: 24 }}>
      <div style={{ ...kickerStyle, fontSize: 20 }}>{n}</div>
      <div
        style={{
          fontFamily: 'var(--osd-font-display)',
          fontSize: 40,
          fontWeight: 700,
          marginTop: 14,
        }}
      >
        {title}
      </div>
      <p style={{ ...ledeStyle, fontSize: 23, marginTop: 10 }}>{detail}</p>
    </div>
  );
}
