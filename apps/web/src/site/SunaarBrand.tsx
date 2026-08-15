type SunaarBrandProps = {
  className?: string;
};

export function SunaarBrand({ className = '' }: SunaarBrandProps) {
  return (
    <span className={['sunaar-brand-lockup', className].filter(Boolean).join(' ')}>
      <img
        className="sunaar-brand-artwork"
        src="/site/images/sunaar-brand-lockup.png"
        width={324}
        height={249}
        alt="Sunaar The Jeweller, A STJ Venture"
        decoding="async"
      />
    </span>
  );
}
