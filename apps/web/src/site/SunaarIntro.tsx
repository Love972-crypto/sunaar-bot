type SunaarIntroProps = {
  leaving?: boolean;
  overlay?: boolean;
};

export function SunaarIntro({ leaving = false, overlay = false }: SunaarIntroProps) {
  return (
    <div
      className={`sunaar-intro${overlay ? ' is-overlay' : ''}${leaving ? ' is-leaving' : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Opening Sunaar The Jeweller"
    >
      <div className="sunaar-intro-brand">
        <span className="sunaar-intro-rule" aria-hidden="true" />
        <strong>SUNAAR</strong>
        <span>THE JEWELLER</span>
      </div>
      <span className="sr-only">Preparing the Sunaar experience</span>
    </div>
  );
}
