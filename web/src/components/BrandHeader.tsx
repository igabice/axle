/**
 * The Ronsco logo with the Axle Manager title. Used on the sidebar, sign-in,
 * invitation and About headers. The `light` variant shows the white logo for
 * dark backgrounds.
 */
export default function BrandHeader({
  title,
  subtitle,
  logoHeight = 32,
  variant = 'dark',
}: {
  title: string;
  subtitle: string;
  logoHeight?: number;
  variant?: 'dark' | 'light';
}) {
  const logo =
    variant === 'light' ? '/branding/ronsco_logo_white.png' : '/branding/ronsco_logo_dark.png';
  return (
    <div className="brand-header">
      <img className="brand-logo" src={logo} alt="Ronsco" style={{ height: logoHeight }} />
      <span className="brand-accent" aria-hidden="true" />
      <div className="brand-name">{title}</div>
      <div className="brand-sub">{subtitle}</div>
    </div>
  );
}
