import { type CSSProperties, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calculator,
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheckBig,
  Coins,
  Copy,
  Flame,
  Gem,
  Info,
  MessageCircle,
  Percent,
  ReceiptText,
  Scale,
  ScanLine,
  ShieldCheck,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles
} from 'lucide-react';
import { useChatDock } from './ChatDockContext';
import { useMotionRuntime } from './motion/MotionRuntime';
import { useSiteContext } from './SiteContext';
import './trustLab.css';

export type TrustLabOrderType = 'regular' | 'custom';

export type TrustLabJewelleryVisual = {
  id: 'gold-pin' | 'plain-ring' | 'antique-ring' | 'gold-chain' | 'antique-kada' | 'antique-set' | 'grand-antique-set';
  title: string;
  rangeLabel: string;
  description: string;
  src: string;
  alt: string;
};

const DEMO_RATE_PER_GRAM = 10_000;
const DEMO_24KT_RATE_PER_GRAM = DEMO_RATE_PER_GRAM * (24 / 22);
const GST_PERCENT = 3;
const CUSTOM_MAKING_PERCENT = 5;
export const TRUST_LAB_WEIGHT_RANGE = { min: 0.1, max: 400, step: 0.1 } as const;
export const OLD_GOLD_WEIGHT_RANGE = { min: 0.1, max: 1000, step: 0.1 } as const;
export const OLD_GOLD_PURITY_RANGE = { min: 1, max: 24, step: 0.1 } as const;
export const OLD_GOLD_PURITY_OPTIONS = [14, 18, 20, 22, 24] as const;

export function normalizeTrustLabWeight(value: string, fallback: number) {
  if (!value.trim()) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  const bounded = Math.max(TRUST_LAB_WEIGHT_RANGE.min, Math.min(TRUST_LAB_WEIGHT_RANGE.max, parsed));
  const snapped = Math.round(bounded / TRUST_LAB_WEIGHT_RANGE.step) * TRUST_LAB_WEIGHT_RANGE.step;
  return Number(snapped.toFixed(1));
}

export function normalizeOldGoldWeight(value: string, fallback: number) {
  if (!value.trim()) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  const bounded = Math.max(OLD_GOLD_WEIGHT_RANGE.min, Math.min(OLD_GOLD_WEIGHT_RANGE.max, parsed));
  return Number(bounded.toFixed(1));
}

export function normalizeOldGoldPurity(value: string, fallback: number) {
  if (!value.trim()) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  const bounded = Math.max(OLD_GOLD_PURITY_RANGE.min, Math.min(OLD_GOLD_PURITY_RANGE.max, parsed));
  return Number(bounded.toFixed(1));
}

export const TRUST_LAB_JEWELLERY_VISUALS = [
  {
    id: 'gold-pin',
    title: 'Minimal gold pin',
    rangeLabel: '0.1g - 1g',
    description: 'A delicate pure-gold form for the lightest weight range.',
    src: '/site/images/trust-lab/gold-pin.webp',
    alt: 'Illustrative small plain gold pin on a pearl studio background'
  },
  {
    id: 'plain-ring',
    title: 'Plain gold ring',
    rangeLabel: 'Above 1g - below 5g',
    description: 'A clean lightweight ring silhouette for everyday gold.',
    src: '/site/images/trust-lab/plain-gold-ring.webp',
    alt: 'Illustrative lightweight plain gold ring on a pearl studio background'
  },
  {
    id: 'antique-ring',
    title: 'Antique gold ring',
    rangeLabel: '5g - below 10g',
    description: 'More gold allows a broader face and deeper handcrafted detail.',
    src: '/site/images/trust-lab/antique-gold-ring.webp',
    alt: 'Illustrative antique-finish gold ring without stones on a pearl studio background'
  },
  {
    id: 'gold-chain',
    title: 'Gold chain',
    rangeLabel: '10g - below 20g',
    description: 'A medium-weight chain form with visible link structure.',
    src: '/site/images/trust-lab/gold-chain.webp',
    alt: 'Illustrative plain gold chain without a pendant on a pearl studio background'
  },
  {
    id: 'antique-kada',
    title: 'Single antique kada',
    rangeLabel: '20g - below 50g',
    description: 'A substantial single kada with traditional gold relief work.',
    src: '/site/images/trust-lab/antique-gold-kada.webp',
    alt: 'Illustrative single antique-finish gold kada without stones on a pearl studio background'
  },
  {
    id: 'antique-set',
    title: 'Antique gold set',
    rangeLabel: '50g - below 100g',
    description: 'A coordinated antique necklace and earring composition.',
    src: '/site/images/trust-lab/antique-gold-set.webp',
    alt: 'Illustrative antique gold necklace and earrings set without stones on a pearl studio background'
  },
  {
    id: 'grand-antique-set',
    title: 'Grand antique gold set',
    rangeLabel: '100g - 400g',
    description: 'A larger ceremonial composition with dense handcrafted detail.',
    src: '/site/images/trust-lab/grand-antique-gold-set.webp',
    alt: 'Illustrative grand antique gold necklace and earrings set without stones on a pearl studio background'
  }
] as const satisfies readonly TrustLabJewelleryVisual[];

export function getTrustLabJewelleryVisual(grams: number): TrustLabJewelleryVisual {
  if (grams <= 1) return TRUST_LAB_JEWELLERY_VISUALS[0];
  if (grams < 5) return TRUST_LAB_JEWELLERY_VISUALS[1];
  if (grams < 10) return TRUST_LAB_JEWELLERY_VISUALS[2];
  if (grams < 20) return TRUST_LAB_JEWELLERY_VISUALS[3];
  if (grams < 50) return TRUST_LAB_JEWELLERY_VISUALS[4];
  if (grams < 100) return TRUST_LAB_JEWELLERY_VISUALS[5];
  return TRUST_LAB_JEWELLERY_VISUALS[6];
}

export function calculateTrustLabEstimate(
  rate22ktPerGram: number,
  grams: number,
  purityKt: number,
  orderType: TrustLabOrderType,
  exactPurityRatePer10g?: number
) {
  const rateForPurityPerGram = exactPurityRatePer10g
    ? exactPurityRatePer10g / 10
    : rate22ktPerGram * (purityKt / 22);
  const metalValue = Math.round(rateForPurityPerGram * grams);
  const makingPercent = orderType === 'custom' ? CUSTOM_MAKING_PERCENT : 0;
  const making = Math.round(metalValue * (makingPercent / 100));
  const gst = Math.round((metalValue + making) * (GST_PERCENT / 100));

  return {
    metalValue,
    making,
    makingPercent,
    gst,
    total: metalValue + making + gst
  };
}

export function calculateOldGoldExchangeEstimate(
  rate24ktPerGram: number,
  meltedWeightGrams: number,
  purityKt: number
) {
  const rateForPurityPerGram = rate24ktPerGram * (purityKt / 24);
  const fineGoldWeight = Number((meltedWeightGrams * (purityKt / 24)).toFixed(3));
  const assessedMetalValue = Math.round(rateForPurityPerGram * meltedWeightGrams);

  return {
    rateForPurityPerGram,
    fineGoldWeight,
    assessedMetalValue,
    deduction: 0,
    exchangeCredit: assessedMetalValue
  };
}

function formatMoney(value: number) {
  return `Rs.${new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(Math.max(0, Math.round(value)))}`;
}

function formatTimestamp(value: string | undefined) {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  }).format(parsed);
}

function formatWeight(value: number, maximumFractionDigits = 3) {
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits }).format(value);
}

function useAnimatedNumber(target: number) {
  const { tier } = useMotionRuntime();
  const [display, setDisplay] = useState(target);
  const previous = useRef(target);

  useEffect(() => {
    if (tier === 'lite' || tier === 'reduced') {
      previous.current = target;
      setDisplay(target);
      return;
    }

    const startedAt = performance.now();
    const from = previous.current;
    let frame = 0;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / 500);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(from + (target - from) * eased));
      if (progress < 1) frame = window.requestAnimationFrame(tick);
      else previous.current = target;
    };

    frame = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frame);
  }, [target, tier]);

  return display;
}

export default function TrustLabPage() {
  const { data, loading, unavailable } = useSiteContext();
  const { openChat } = useChatDock();
  const [grams, setGrams] = useState(10);
  const [gramsDraft, setGramsDraft] = useState('10');
  const [purityKt, setPurityKt] = useState(22);
  const [orderType, setOrderType] = useState<TrustLabOrderType>('regular');
  const [useDemoRate, setUseDemoRate] = useState(true);
  const [showFormula, setShowFormula] = useState(false);
  const [exchangeWeight, setExchangeWeight] = useState(10);
  const [exchangeWeightDraft, setExchangeWeightDraft] = useState('10');
  const [exchangePurityKt, setExchangePurityKt] = useState(22);
  const [exchangePurityDraft, setExchangePurityDraft] = useState('22');
  const [showExchangeFormula, setShowExchangeFormula] = useState(false);
  const [toast, setToast] = useState('');
  const liveRate = data?.goldRate?.rate22ktPerGram ?? null;
  const exactPurityRatePer10g = data?.goldRate?.ratesPer10g[`${purityKt}kt` as '24kt' | '22kt' | '18kt'];
  const live24ktRatePer10g = data?.goldRate?.ratesPer10g['24kt'] ?? null;
  const live24ktRatePerGram = live24ktRatePer10g ? live24ktRatePer10g / 10 : null;

  useEffect(() => {
    if (liveRate) setUseDemoRate(false);
  }, [liveRate]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 2200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (typeof window.Image !== 'function') return;
    TRUST_LAB_JEWELLERY_VISUALS.forEach(({ src }) => {
      const image = new window.Image();
      image.src = src;
    });
  }, []);

  const activeRate = liveRate ?? (useDemoRate ? DEMO_RATE_PER_GRAM : null);
  const estimate = useMemo(
    () => activeRate ? calculateTrustLabEstimate(activeRate, grams, purityKt, orderType, exactPurityRatePer10g) : null,
    [activeRate, exactPurityRatePer10g, grams, orderType, purityKt]
  );
  const jewelleryVisual = useMemo(() => getTrustLabJewelleryVisual(grams), [grams]);
  const animatedMetal = useAnimatedNumber(estimate?.metalValue ?? 0);
  const animatedMaking = useAnimatedNumber(estimate?.making ?? 0);
  const animatedGst = useAnimatedNumber(estimate?.gst ?? 0);
  const animatedTotal = useAnimatedNumber(estimate?.total ?? 0);
  const exchangeActive24ktRate = live24ktRatePerGram ?? (!liveRate && useDemoRate ? DEMO_24KT_RATE_PER_GRAM : null);
  const exchangeEstimate = useMemo(
    () => exchangeActive24ktRate
      ? calculateOldGoldExchangeEstimate(exchangeActive24ktRate, exchangeWeight, exchangePurityKt)
      : null,
    [exchangeActive24ktRate, exchangePurityKt, exchangeWeight]
  );
  const animatedExchangeCredit = useAnimatedNumber(exchangeEstimate?.exchangeCredit ?? 0);
  const isDemo = !liveRate && useDemoRate;
  const isExchangeDemo = !live24ktRatePerGram && Boolean(exchangeActive24ktRate);
  const effectivePurityRatePerGram = exactPurityRatePer10g
    ? exactPurityRatePer10g / 10
    : activeRate
      ? activeRate * (purityKt / 22)
      : null;
  const rateLabel = liveRate
    ? exactPurityRatePer10g
      ? `Verified ${purityKt}kt rate: ${formatMoney(exactPurityRatePer10g)} / 10g`
      : `${purityKt}kt reference adjusted from verified 22kt: ${formatMoney(effectivePurityRatePerGram ?? 0)} / g`
    : `Demo reference: ${formatMoney(DEMO_RATE_PER_GRAM)} / g`;
  const whatsappUrl = data?.whatsappUrl ?? 'https://wa.me/917028970289';
  const whatsappText = encodeURIComponent(
    `I used Sunaar Trust Lab for a rough ${grams}g ${purityKt}kt ${orderType} gold jewellery estimate. Please confirm the current rate, product details and final showroom quote.`
  );
  const whatsappHref = `${whatsappUrl}${whatsappUrl.includes('?') ? '&' : '?'}text=${whatsappText}`;
  const exchangeWhatsappText = encodeURIComponent(
    `I used Sunaar Trust Lab for a rough old-gold exchange estimate: ${exchangeWeight}g after melting at ${exchangePurityKt}kt. Please confirm the purity test, current applicable rate and exchange credit at the showroom.`
  );
  const exchangeWhatsappHref = `${whatsappUrl}${whatsappUrl.includes('?') ? '&' : '?'}text=${exchangeWhatsappText}`;
  const exchangeRateLabel = live24ktRatePerGram
    ? `Verified 24kt base rate: ${formatMoney(live24ktRatePer10g ?? 0)} / 10g`
    : exchangeActive24ktRate
      ? `Demo 24kt base reference: ${formatMoney(exchangeActive24ktRate)} / g`
      : 'A verified 24kt admin rate is required for this calculation.';
  const exchangeComparisons = useMemo(
    () => OLD_GOLD_PURITY_OPTIONS.map((purity) => {
      const comparison = exchangeActive24ktRate
        ? calculateOldGoldExchangeEstimate(exchangeActive24ktRate, exchangeWeight, purity)
        : null;
      return { purity, comparison };
    }),
    [exchangeActive24ktRate, exchangeWeight]
  );

  function commitWeightDraft() {
    const nextGrams = normalizeTrustLabWeight(gramsDraft, grams);
    setGrams(nextGrams);
    setGramsDraft(String(nextGrams));
  }

  function commitExchangeWeightDraft() {
    const nextWeight = normalizeOldGoldWeight(exchangeWeightDraft, exchangeWeight);
    setExchangeWeight(nextWeight);
    setExchangeWeightDraft(String(nextWeight));
  }

  function commitExchangePurityDraft() {
    const nextPurity = normalizeOldGoldPurity(exchangePurityDraft, exchangePurityKt);
    setExchangePurityKt(nextPurity);
    setExchangePurityDraft(String(nextPurity));
  }

  function selectExchangePurity(purity: number) {
    setExchangePurityKt(purity);
    setExchangePurityDraft(String(purity));
  }

  async function copyEstimate() {
    if (!estimate) return;
    const summary = [
      'Sunaar Trust Lab rough estimate',
      `Reference: ${isDemo ? 'Demo rate, not today\'s rate' : rateLabel}`,
      `Weight: ${grams}g`,
      `Purity: ${purityKt}kt`,
      `Pre-GST metal value: ${formatMoney(estimate.metalValue)}`,
      `Making: ${formatMoney(estimate.making)} (${estimate.makingPercent}%)`,
      `Approx GST: ${formatMoney(estimate.gst)} (${GST_PERCENT}%)`,
      `Rough total: ${formatMoney(estimate.total)}`,
      'Stones, product details, discounts and the final showroom invoice are excluded.'
    ].join('\n');

    try {
      await navigator.clipboard.writeText(summary);
      setToast('Estimate summary copied');
    } catch {
      setToast('Copy is unavailable on this device');
    }
  }

  async function copyExchangeEstimate() {
    if (!exchangeEstimate) return;
    const summary = [
      'Sunaar Trust Lab old-gold exchange estimate',
      `Reference: ${isExchangeDemo ? 'Demo 24kt rate, not today\'s rate' : exchangeRateLabel}`,
      `Weight after melting: ${formatWeight(exchangeWeight, 1)}g`,
      `Karatmeter purity: ${formatWeight(exchangePurityKt, 1)}kt (${formatWeight((exchangePurityKt / 24) * 100, 1)}%)`,
      `Applied rate: ${formatMoney(exchangeEstimate.rateForPurityPerGram)} / g`,
      `Assessed metal value: ${formatMoney(exchangeEstimate.assessedMetalValue)}`,
      'Old-gold exchange deduction: Rs.0',
      `Rough exchange credit: ${formatMoney(exchangeEstimate.exchangeCredit)}`,
      'Indicative only. Final value requires showroom melting, certified Karatmeter testing and current-rate confirmation. Credit is for a new Sunaar purchase only; no cash payout.'
    ].join('\n');

    try {
      await navigator.clipboard.writeText(summary);
      setToast('Old-gold estimate copied');
    } catch {
      setToast('Copy is unavailable on this device');
    }
  }

  return (
    <div className="trust-lab-page">
      <section className="trust-lab-hero">
        <div className="trust-lab-hero-copy">
          <p><ShieldCheck size={15} /> Sunaar Trust Lab / transparent jewellery math</p>
          <h1>Truth is<br /><em>beautiful.</em></h1>
          <span>See how weight, purity, making and GST shape a jewellery estimate, then calculate old-gold exchange value after melting.</span>
        </div>
        <div className="trust-lab-proof" aria-label="Trust Lab reference facts">
          <article><strong>{data?.goldRate?.sourceType === 'owner_verified' ? '3 rates' : '22kt'}</strong><span>Verified rate reference</span></article>
          <article><strong>3%</strong><span>Approx jewellery GST</span></article>
          <article><strong>0%</strong><span>Regular/non-custom making</span></article>
        </div>
      </section>

      <section className="trust-lab-workspace" aria-label="Gold jewellery estimate lab">
        <div className="trust-lab-controls">
          <header>
            <p><SlidersHorizontal size={15} /> Build the estimate</p>
            <span>01 / Inputs</span>
          </header>

          <div className="trust-lab-control-group">
            <div className="trust-lab-weight-label">
              <label htmlFor="trust-lab-weight">Gold weight</label>
              <div>
                <input
                  aria-label="Gold weight in grams"
                  type="number"
                  min={TRUST_LAB_WEIGHT_RANGE.min}
                   max={TRUST_LAB_WEIGHT_RANGE.max}
                   step={TRUST_LAB_WEIGHT_RANGE.step}
                   value={gramsDraft}
                   onChange={(event) => setGramsDraft(event.target.value)}
                   onBlur={commitWeightDraft}
                />
                <span>g</span>
              </div>
            </div>
            <input
              id="trust-lab-weight"
              className="trust-lab-range"
              type="range"
              min={TRUST_LAB_WEIGHT_RANGE.min}
              max={TRUST_LAB_WEIGHT_RANGE.max}
               step={TRUST_LAB_WEIGHT_RANGE.step}
               value={grams}
               onChange={(event) => {
                 const nextGrams = Number(event.target.value);
                 setGrams(nextGrams);
                 setGramsDraft(String(nextGrams));
               }}
              style={{
                '--trust-lab-progress': `${((grams - TRUST_LAB_WEIGHT_RANGE.min) / (TRUST_LAB_WEIGHT_RANGE.max - TRUST_LAB_WEIGHT_RANGE.min)) * 100}%`
              } as CSSProperties}
            />
            <div className="trust-lab-range-marks"><span>0.1g</span><span>100g</span><span>200g</span><span>400g</span></div>
          </div>

          <fieldset className="trust-lab-control-group">
            <legend>Purity reference</legend>
            <div className="trust-lab-purity-options">
              {[14, 18, 22].map((purity) => (
                <button
                  key={purity}
                  type="button"
                  className={purityKt === purity ? 'is-selected' : ''}
                  onClick={() => setPurityKt(purity)}
                  aria-pressed={purityKt === purity}
                >
                  {purityKt === purity && <Check size={15} />}
                  <strong>{purity}kt</strong>
                  <span>{Math.round((purity / 24) * 1000) / 10}% pure</span>
                </button>
              ))}
            </div>
          </fieldset>

          <fieldset className="trust-lab-control-group">
            <legend>Jewellery type</legend>
            <div className="trust-lab-type-options">
              <button type="button" className={orderType === 'regular' ? 'is-selected' : ''} onClick={() => setOrderType('regular')} aria-pressed={orderType === 'regular'}>
                <span><Sparkles size={18} /><strong>Regular / non-custom</strong></span>
                <b>0% making</b>
              </button>
              <button type="button" className={orderType === 'custom' ? 'is-selected' : ''} onClick={() => setOrderType('custom')} aria-pressed={orderType === 'custom'}>
                <span><Gem size={18} /><strong>Custom order</strong></span>
                <b>5% making</b>
              </button>
            </div>
          </fieldset>

          <div className={`trust-lab-rate-status ${liveRate ? 'is-live' : 'is-unavailable'}`}>
            {liveRate ? <ShieldCheck size={19} /> : <CircleAlert size={19} />}
            <div>
              <strong>{loading ? 'Checking the verified rate' : liveRate ? 'Verified live rate connected' : 'Verified live rate is unavailable'}</strong>
              <p>
                {liveRate
                  ? `Rate as on ${formatTimestamp(data?.goldRate?.fetchedAt)}.`
                  : unavailable
                    ? 'Rate service could not be reached. No live number is being invented.'
                    : 'Demo values are clearly labelled and are not today\'s Sunaar quote.'}
              </p>
            </div>
            {!liveRate && <button type="button" onClick={() => openChat('Aaj ka verified 22kt gold rate kya hai?')}>Ask</button>}
          </div>

          {!liveRate && !loading && (
            <label className="trust-lab-demo-toggle">
              <input type="checkbox" checked={useDemoRate} onChange={(event) => setUseDemoRate(event.target.checked)} />
              <span aria-hidden="true" />
              <div><strong>Preview with a demo rate</strong><small>{formatMoney(DEMO_RATE_PER_GRAM)} / g, not today's rate</small></div>
            </label>
          )}
        </div>

        <div className="trust-lab-scale-stage">
          <header>
            <p><Scale size={15} /> Visual scale</p>
            <span>02 / Composition</span>
          </header>
          <div className="trust-lab-scale">
            <div className="trust-lab-scale-halo" />
            <figure key={jewelleryVisual.id} className="trust-lab-jewellery-visual">
              <div className="trust-lab-jewellery-media">
                <img
                  src={jewelleryVisual.src}
                  alt={jewelleryVisual.alt}
                  width="900"
                  height="900"
                  decoding="async"
                />
              </div>
              <figcaption>
                <div>
                  <span>{jewelleryVisual.rangeLabel}</span>
                  <strong>{jewelleryVisual.title}</strong>
                  <p>{jewelleryVisual.description}</p>
                </div>
                <div className="trust-lab-visual-weight">
                  <span>Selected</span>
                  <strong>{grams.toFixed(grams % 1 ? 1 : 0)}<small>g</small></strong>
                  <p>{purityKt}kt / {orderType === 'regular' ? '0% making' : '5% making'}</p>
                </div>
              </figcaption>
            </figure>
            <p className="trust-lab-visual-note">Illustrative category visual only. Exact design, finished weight and availability are confirmed at the showroom.</p>
          </div>
          <div className="trust-lab-equation">
            {exactPurityRatePer10g && liveRate ? (
              <><span>{formatMoney(exactPurityRatePer10g / 10)} / g</span><b>x</b><span>{grams}g</span></>
            ) : (
              <><span>{formatMoney(activeRate ?? 0)} / g</span><b>x</b><span>{grams}g</span><b>x</b><span>{purityKt} / 22</span></>
            )}
          </div>
          <p className="trust-lab-caption">
            {exactPurityRatePer10g && liveRate
              ? `The owner-verified ${purityKt}kt rate x weight gives the rough pre-GST metal value.`
              : 'Rate x weight x purity adjustment gives the rough pre-GST metal value.'}
          </p>
        </div>

        <div className="trust-lab-receipt">
          <header>
            <p><ReceiptText size={15} /> Transparent receipt</p>
            <span>03 / Rough value</span>
          </header>
          {estimate ? (
            <div className="trust-lab-receipt-content">
              <div className={`trust-lab-source ${isDemo ? 'is-demo' : 'is-live'}`}>
                {isDemo ? <Info size={17} /> : <ShieldCheck size={17} />}
                <div><strong>{isDemo ? 'Demo reference only' : 'Verified live reference'}</strong><span>{rateLabel}</span></div>
              </div>
              <div className="trust-lab-lines">
                <div><span>Pre-GST metal value <small>{grams}g / {purityKt}kt</small></span><strong>{formatMoney(animatedMetal)}</strong></div>
                <div><span>Making charge <small>{estimate.makingPercent}%</small></span><strong className={estimate.making === 0 ? 'is-zero' : ''}>{formatMoney(animatedMaking)}</strong></div>
                <div><span>Approx GST <small>{GST_PERCENT}%</small></span><strong>{formatMoney(animatedGst)}</strong></div>
              </div>
              <div className="trust-lab-total" aria-live="polite">
                <span>Rough GST-inclusive value</span><strong>{formatMoney(animatedTotal)}</strong><small>Not a final product quote</small>
              </div>
              <button className="trust-lab-formula-toggle" type="button" onClick={() => setShowFormula((value) => !value)} aria-expanded={showFormula}>
                <span><Calculator size={17} /> See the exact formula</span><ChevronDown className={showFormula ? 'is-open' : ''} size={17} />
              </button>
              {showFormula && (
                <div className="trust-lab-formula">
                  <code>
                    {exactPurityRatePer10g && liveRate
                      ? `${formatMoney(exactPurityRatePer10g / 10)} x ${grams} = ${formatMoney(estimate.metalValue)}`
                      : `${formatMoney(activeRate ?? 0)} x ${grams} x (${purityKt} / 22) = ${formatMoney(estimate.metalValue)}`}
                  </code>
                  <p>GST is calculated on metal value plus applicable making. Numbers are rounded to the nearest rupee.</p>
                </div>
              )}
              <div className="trust-lab-actions">
                <button type="button" onClick={copyEstimate}><Copy size={17} /> Copy estimate</button>
                <a href={whatsappHref} target="_blank" rel="noreferrer"><MessageCircle size={17} /> Ask Sunaar</a>
              </div>
            </div>
          ) : (
            <div className="trust-lab-locked">
              <ShieldCheck size={31} />
              <h2>No unverified number shown.</h2>
              <p>Turn on the clearly labelled demo reference, or ask Sunaar for today's verified rate.</p>
              <button type="button" onClick={() => openChat('Aaj ka verified 22kt gold rate kya hai?')}>Ask for verified rate <ArrowRight size={16} /></button>
            </div>
          )}
        </div>
      </section>

      <section className="trust-lab-exchange" aria-labelledby="trust-lab-exchange-heading">
        <header className="trust-lab-exchange-intro">
          <div>
            <p><Flame size={15} /> Old gold exchange / after melting</p>
            <h2 id="trust-lab-exchange-heading">From melted weight<br />to <em>clear value.</em></h2>
          </div>
          <p>Enter the final gold weight after melting and the certified Karatmeter result. The calculator applies the current purity-wise rate and shows the full old-gold exchange credit.</p>
        </header>

        <ol className="trust-lab-exchange-process" aria-label="Old gold exchange process">
          <li><span>01</span><Flame size={18} /><div><strong>Melt in front of you</strong><small>After your signed consent</small></div></li>
          <li><span>02</span><Scale size={18} /><div><strong>Record melted weight</strong><small>Use the final gold weight</small></div></li>
          <li><span>03</span><ScanLine size={18} /><div><strong>Test on Karatmeter</strong><small>Use the certified purity result</small></div></li>
          <li><span>04</span><CircleCheckBig size={18} /><div><strong>100% assessed value</strong><small>Zero old-gold deduction</small></div></li>
        </ol>

        <div className="trust-lab-exchange-workspace">
          <div className="trust-lab-exchange-controls">
            <header>
              <p><SlidersHorizontal size={15} /> Enter test results</p>
              <span>After melting</span>
            </header>

            <div className={`trust-lab-exchange-rate ${live24ktRatePerGram ? 'is-live' : exchangeActive24ktRate ? 'is-demo' : 'is-unavailable'}`}>
              {live24ktRatePerGram ? <ShieldCheck size={20} /> : exchangeActive24ktRate ? <Info size={20} /> : <CircleAlert size={20} />}
              <div>
                <strong>Today's 24K gold rate</strong>
                <span className="trust-lab-exchange-rate-value">
                  {exchangeActive24ktRate ? formatMoney(exchangeActive24ktRate * 10) : 'Unavailable'}
                  {exchangeActive24ktRate && <small>/ 10g</small>}
                </span>
                <p>
                  {live24ktRatePerGram
                    ? `Published from Internal Admin${data?.goldRate?.fetchedAt ? `, verified ${formatTimestamp(data.goldRate.fetchedAt)}` : ''}.`
                    : exchangeActive24ktRate
                      ? 'Demo preview only. Publish today\'s 24K rate from Internal Admin for the live calculation.'
                      : 'Publish today\'s verified 24K rate from Internal Admin to enable exchange values.'}
                </p>
              </div>
            </div>

            <div className="trust-lab-exchange-field">
              <label htmlFor="trust-lab-exchange-weight">Gold weight</label>
              <div className="trust-lab-exchange-number">
                <input
                  id="trust-lab-exchange-weight"
                  aria-label="Final gold weight after melting in grams"
                  type="number"
                  min={OLD_GOLD_WEIGHT_RANGE.min}
                  max={OLD_GOLD_WEIGHT_RANGE.max}
                  step={OLD_GOLD_WEIGHT_RANGE.step}
                  value={exchangeWeightDraft}
                  onChange={(event) => {
                    const nextDraft = event.target.value;
                    const nextWeight = Number(nextDraft);
                    setExchangeWeightDraft(nextDraft);
                    if (
                      Number.isFinite(nextWeight) &&
                      nextWeight >= OLD_GOLD_WEIGHT_RANGE.min &&
                      nextWeight <= OLD_GOLD_WEIGHT_RANGE.max
                    ) setExchangeWeight(nextWeight);
                  }}
                  onBlur={commitExchangeWeightDraft}
                />
                <span>grams</span>
              </div>
              <small>Enter only the gold weight recorded after melting, without stones or non-gold parts.</small>
            </div>

            <fieldset className="trust-lab-exchange-field">
              <legend>Karatmeter purity result</legend>
              <div className="trust-lab-exchange-purity-options">
                {OLD_GOLD_PURITY_OPTIONS.map((purity) => (
                  <button
                    key={purity}
                    type="button"
                    className={exchangePurityKt === purity ? 'is-selected' : ''}
                    onClick={() => selectExchangePurity(purity)}
                    aria-pressed={exchangePurityKt === purity}
                  >
                    <strong>{purity}K</strong>
                    <span>{formatWeight((purity / 24) * 100, 1)}%</span>
                  </button>
                ))}
              </div>
              <label className="trust-lab-exchange-exact" htmlFor="trust-lab-exchange-purity">
                <span><strong>Exact Karatmeter reading</strong><small>Use this when the result is between standard karats.</small></span>
                <span className="trust-lab-exchange-exact-input">
                  <input
                    id="trust-lab-exchange-purity"
                    aria-label="Exact Karatmeter purity in karats"
                    type="number"
                    min={OLD_GOLD_PURITY_RANGE.min}
                    max={OLD_GOLD_PURITY_RANGE.max}
                    step={OLD_GOLD_PURITY_RANGE.step}
                    value={exchangePurityDraft}
                    onChange={(event) => {
                      const nextDraft = event.target.value;
                      const nextPurity = Number(nextDraft);
                      setExchangePurityDraft(nextDraft);
                      if (
                        Number.isFinite(nextPurity) &&
                        nextPurity >= OLD_GOLD_PURITY_RANGE.min &&
                        nextPurity <= OLD_GOLD_PURITY_RANGE.max
                      ) setExchangePurityKt(nextPurity);
                    }}
                    onBlur={commitExchangePurityDraft}
                  />
                  <span>K</span>
                </span>
              </label>
            </fieldset>

          </div>

          <div className="trust-lab-exchange-result">
            <header>
              <p><ReceiptText size={15} /> Exchange value</p>
              <span>Zero deduction</span>
            </header>

            {exchangeEstimate ? (
              <div className="trust-lab-exchange-result-content">
                <div className="trust-lab-exchange-value" aria-live="polite">
                  <span>Estimated exchange credit</span>
                  <strong>{formatMoney(animatedExchangeCredit)}</strong>
                  <small>100% of the assessed old-gold metal value</small>
                </div>

                <div className="trust-lab-exchange-breakdown">
                  <div><span>After-melting weight</span><strong>{formatWeight(exchangeWeight, 1)}g</strong></div>
                  <div><span>Assessed purity</span><strong>{formatWeight(exchangePurityKt, 1)}K <small>/ {formatWeight((exchangePurityKt / 24) * 100, 1)}%</small></strong></div>
                  <div><span>Pure-gold equivalent</span><strong>{formatWeight(exchangeEstimate.fineGoldWeight)}g</strong></div>
                  <div><span>Applied purity rate</span><strong>{formatMoney(exchangeEstimate.rateForPurityPerGram)} <small>/ g</small></strong></div>
                  <div className="is-zero"><span>Old-gold deduction</span><strong>{formatMoney(exchangeEstimate.deduction)}</strong></div>
                </div>

                <div className="trust-lab-exchange-comparison">
                  <div className="trust-lab-exchange-comparison-heading">
                    <span>Same melted weight at other purities</span>
                    <small>{formatWeight(exchangeWeight, 1)}g comparison</small>
                  </div>
                  <div className="trust-lab-exchange-comparison-list">
                    {exchangeComparisons.map(({ purity, comparison }) => (
                      <div key={purity} className={exchangePurityKt === purity ? 'is-selected' : ''}>
                        <span><strong>{purity}K</strong><small>{formatWeight((purity / 24) * 100, 1)}% pure</small></span>
                        <span>{comparison ? `${formatMoney(comparison.rateForPurityPerGram)} / g` : 'Rate unavailable'}</span>
                        <strong>{comparison ? formatMoney(comparison.exchangeCredit) : '-'}</strong>
                      </div>
                    ))}
                  </div>
                </div>

                <button className="trust-lab-exchange-formula-toggle" type="button" onClick={() => setShowExchangeFormula((value) => !value)} aria-expanded={showExchangeFormula}>
                  <span><Calculator size={17} /> See exchange formula</span><ChevronDown className={showExchangeFormula ? 'is-open' : ''} size={17} />
                </button>
                {showExchangeFormula && (
                  <div className="trust-lab-exchange-formula">
                    <code>
                      {`${formatMoney(exchangeActive24ktRate ?? 0)} / g x (${formatWeight(exchangePurityKt, 1)} / 24) x ${formatWeight(exchangeWeight, 1)}g = ${formatMoney(exchangeEstimate.exchangeCredit)}`}
                    </code>
                    <p>Purity-wise rate is derived only from the provided 24kt rate. Exchange credit = final melted weight x derived purity rate. Old-gold deduction: zero.</p>
                  </div>
                )}

                <div className="trust-lab-exchange-actions">
                  <button type="button" onClick={copyExchangeEstimate}><Copy size={17} /> Copy estimate</button>
                  <a href={exchangeWhatsappHref} target="_blank" rel="noreferrer"><MessageCircle size={17} /> Confirm at showroom</a>
                </div>
              </div>
            ) : (
              <div className="trust-lab-exchange-locked">
                <ShieldCheck size={31} />
                <h3>No unverified value shown.</h3>
                <p>Use the clearly labelled demo rate above, or ask Sunaar for today's verified rate.</p>
              </div>
            )}
          </div>
        </div>

        <footer className="trust-lab-exchange-policy">
          <ShoppingBag size={20} />
          <div><strong>Exchange credit, not cash payout.</strong><p>This estimate is for old gold brought against a new Sunaar purchase. Final credit is confirmed only after consent-led melting, certified Karatmeter testing, final weight and the applicable showroom rate.</p></div>
        </footer>
      </section>

      <section className="trust-lab-scope" aria-labelledby="trust-lab-scope-heading">
        <header>
          <p>What this number means</p>
          <h2 id="trust-lab-scope-heading">Clear enough to trust.<br />Careful enough not to mislead.</h2>
        </header>
        <div>
          <article className="is-included">
            <div><Check size={19} /><span>Included in rough math</span></div>
            <ul>
              <li><Coins size={17} /> Gold weight and selected purity</li>
              <li><Percent size={17} /> Applicable making and approx 3% GST</li>
              <li><Flame size={17} /> Old-gold weight x purity-wise rate</li>
            </ul>
          </article>
          <article>
            <div><Info size={19} /><span>Confirmed only at showroom</span></div>
            <ul>
              <li><Gem size={17} /> Stones, diamonds and product details</li>
              <li><ScanLine size={17} /> Melting weight and certified purity result</li>
              <li><ReceiptText size={17} /> Discounts and final invoice</li>
            </ul>
          </article>
        </div>
      </section>

      <div className={`trust-lab-toast ${toast ? 'is-visible' : ''}`} role="status" aria-live="polite">{toast}</div>
    </div>
  );
}
