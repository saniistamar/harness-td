import { headingStyle, kickerStyle, ledeStyle } from '../theme';

type HeadProps = {
  kicker: string;
  title: string;
  lede?: string;
};

export default function Head({ kicker, title, lede }: HeadProps) {
  return (
    <div>
      <div style={kickerStyle}>{kicker}</div>
      <h2 style={{ ...headingStyle, marginTop: 16 }}>{title}</h2>
      {lede ? <p style={{ ...ledeStyle, marginTop: 16 }}>{lede}</p> : null}
    </div>
  );
}
