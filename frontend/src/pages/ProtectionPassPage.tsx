/**
 * CONCEPT ONLY: a static page presenting a proposed monthly "SIXT Protection Pass".
 *
 * All prices, coverage and terms below are illustrative sample content, not SIXT offers or insurance terms.
 * This page calls no API, is not connected to booking or checkout, and keeps no state after a reload.
 */
import { Check, ChevronDown, Info, ShieldCheck, X } from 'lucide-react'
import { useState } from 'react'
import { SiteHeader } from '../components/layout/SiteHeader'
import { money } from '../lib/format'
import '../components/concept/protection-pass.css'

const EUR = (amount: number) => money({ amount, currency: 'EUR' }, true)

// ---- Illustrative sample content -------------------------------------------------------------------

const MONTHLY_PRICE = 19.9
const ADDON_CREDIT = 10

const BENEFITS = [
  {
    title: 'Collision damage cover on every rental',
    text: 'Reduced excess on damage to the rental car, for any eligible rental during the month.',
  },
  {
    title: 'Theft protection included',
    text: 'Cover if the rental car is stolen, with the same reduced excess.',
  },
  {
    title: 'Glass, tyres and windscreen',
    text: 'Repairs to windows, mirrors and tyres without paying the excess.',
  },
  {
    title: `${EUR(ADDON_CREDIT)} add-on credit each month`,
    text: 'Use it on extras such as a child seat or an additional driver. Unused credit does not roll over.',
  },
  {
    title: '10% off further add-ons',
    text: 'A member discount on extras once the monthly credit is used up.',
  },
]

const ELIGIBILITY = [
  'Drivers aged 21 or over with a full licence held for at least one year',
  'Car rentals of up to 28 days booked with a SIXT account',
  'Rentals picked up in participating countries',
]

const EXCLUSIONS = [
  'Vans, trucks, luxury and sports car categories',
  'Damage from driving under the influence, off-road use or breaking the rental agreement',
  'Personal belongings and injuries (not covered by vehicle protection)',
  'Fuel, tolls, fines and cleaning fees',
]

const CANCELLATION = [
  'Cancel any time before the next monthly renewal; the pass stays active until the end of the paid month',
  'No refunds for partly used months',
  'Rentals that start while the pass is active stay covered until they end',
]

// A sample 3-day booking, with and without an active pass.
const EXAMPLE = {
  car: 'Compact car, 3 days',
  rental: 64.99,
  protection: 47.7, // illustrative per-rental protection price without the pass
  addon: { label: 'Child seat', price: 18.0 },
}

// ---- Page ------------------------------------------------------------------------------------------------

export default function ProtectionPassPage() {
  // Prototype-only state: lives in memory, reset on reload. Nothing is sent anywhere.
  const [subscribed, setSubscribed] = useState(false)
  const [detailsOpen, setDetailsOpen] = useState(false)

  const withoutPass = EXAMPLE.rental + EXAMPLE.protection + EXAMPLE.addon.price
  const addonAfterCredit = Math.max(0, EXAMPLE.addon.price - ADDON_CREDIT)
  const withPass = EXAMPLE.rental + addonAfterCredit

  return (
    <div className="orbit-page pp-page min-h-dvh bg-ink text-white">
      <SiteHeader />

      <p className="pp-concept-banner" role="note">
        <Info size={16} aria-hidden="true" />
        <span>
          <strong>Concept preview.</strong> All prices, coverage and terms on this page are illustrative concept
          content, not official SIXT offers or valid insurance terms.
        </span>
      </p>

      <main className="pp-main">
        {/* Hero */}
        <section className="pp-hero" aria-labelledby="pp-title">
          <div className="pp-hero__text">
            <p className="orbit-eyebrow">
              <span aria-hidden="true" className="orbit-dot" /> Concept · SIXT Protection Pass
            </p>
            <h1 id="pp-title">Protection for every rental. One monthly price.</h1>
            <p className="pp-lead">
              An idea for frequent renters: instead of choosing protection on every booking, one monthly pass covers
              all eligible rentals and adds credit for extras.
            </p>
          </div>

          <aside className="pp-price" aria-label="Illustrative monthly price">
            <span className="pp-tag">Illustrative price</span>
            <p className="pp-price__amount">
              {EUR(MONTHLY_PRICE)}
              <span>/ month</span>
            </p>
            <p className="pp-price__note">Sample figure for the concept. Not an offer.</p>
            <ul className="pp-price__points">
              <li><Check size={16} aria-hidden="true" /> Cover on every eligible rental</li>
              <li><Check size={16} aria-hidden="true" /> {EUR(ADDON_CREDIT)} add-on credit each month</li>
              <li><Check size={16} aria-hidden="true" /> Cancel before any renewal</li>
            </ul>

            <div className="pp-actions">
              {subscribed ? (
                <button type="button" className="journey-button journey-button--quiet" onClick={() => setSubscribed(false)}>
                  Reset prototype
                </button>
              ) : (
                <button type="button" className="journey-button" onClick={() => setSubscribed(true)}>
                  <ShieldCheck size={16} aria-hidden="true" /> Subscribe (prototype)
                </button>
              )}
              <button
                type="button"
                className="pp-link"
                aria-expanded={detailsOpen}
                aria-controls="pp-details"
                onClick={() => setDetailsOpen((o) => !o)}
              >
                {detailsOpen ? 'Hide plan details' : 'See plan details'}
                <ChevronDown size={16} aria-hidden="true" className={detailsOpen ? 'is-open' : undefined} />
              </button>
            </div>

            <div aria-live="polite">
              {subscribed && (
                <div className="pp-subscribed" role="status">
                  <p className="pp-subscribed__title">
                    <Check size={18} aria-hidden="true" /> You’re subscribed
                  </p>
                  <p>
                    Prototype only: no subscription, payment, account change or booking change was made. This state
                    disappears when you reload the page.
                  </p>
                </div>
              )}
            </div>
          </aside>
        </section>

        {/* Plan details (expandable) */}
        <section id="pp-details" className="pp-details" hidden={!detailsOpen} aria-label="Plan details">
          <div className="pp-details__grid">
            <TermList title="Who it’s for" tone="check" items={ELIGIBILITY} />
            <TermList title="What’s not covered" tone="cross" items={EXCLUSIONS} />
            <TermList title="Cancelling the pass" tone="info" items={CANCELLATION} />
          </div>
          <p className="pp-fineprint">Illustrative concept terms. Real terms would be set by SIXT and its insurance partners.</p>
        </section>

        {/* Benefits */}
        <section className="pp-section" aria-labelledby="pp-benefits">
          <h2 id="pp-benefits">What the pass could include</h2>
          <ul className="pp-benefits">
            {BENEFITS.map((b) => (
              <li key={b.title} className="pp-card">
                <ShieldCheck size={22} aria-hidden="true" />
                <h3>{b.title}</h3>
                <p>{b.text}</p>
              </li>
            ))}
          </ul>
          <p className="pp-fineprint">Illustrative concept content. Coverage limits and excess amounts are not defined.</p>
        </section>

        {/* Terms, always visible on the page as well */}
        <section className="pp-section" aria-labelledby="pp-terms">
          <h2 id="pp-terms">Eligibility, exclusions and cancellation</h2>
          <div className="pp-details__grid">
            <TermList title="Eligibility" tone="check" items={ELIGIBILITY} />
            <TermList title="Exclusions" tone="cross" items={EXCLUSIONS} />
            <TermList title="Cancellation" tone="info" items={CANCELLATION} />
          </div>
          <p className="pp-fineprint">Illustrative concept terms, not valid insurance terms.</p>
        </section>

        {/* Example booking: deliberately separate from the real booking flow */}
        <section className="pp-example" aria-labelledby="pp-example-title">
          <p className="pp-example__label">Example only—not connected to checkout.</p>
          <h2 id="pp-example-title">How an active pass might change a booking total</h2>
          <p className="pp-example__intro">A sample {EXAMPLE.car.toLowerCase()} with one extra. All amounts are illustrative.</p>

          <div className="pp-compare">
            <ExampleColumn
              title="Without the pass"
              rows={[
                ['Rental, 3 days', EUR(EXAMPLE.rental)],
                ['Protection for this rental', EUR(EXAMPLE.protection)],
                [EXAMPLE.addon.label, EUR(EXAMPLE.addon.price)],
              ]}
              total={EUR(withoutPass)}
            />
            <ExampleColumn
              title="With an active pass"
              highlight
              rows={[
                ['Rental, 3 days', EUR(EXAMPLE.rental)],
                ['Protection for this rental', 'Included'],
                [`${EXAMPLE.addon.label} (after ${EUR(ADDON_CREDIT)} credit)`, EUR(addonAfterCredit)],
              ]}
              total={EUR(withPass)}
            />
          </div>
          <p className="pp-example__foot">
            In this example the booking costs {EUR(withoutPass - withPass)} less, before the {EUR(MONTHLY_PRICE)} monthly
            pass. Real booking prices on this site are not affected.
          </p>
        </section>

        <footer className="pp-footer">
          <p>
            SIXT Protection Pass is a concept for discussion. It is not available to buy, and nothing on this page is an
            offer, a quote or insurance cover.
          </p>
        </footer>
      </main>
    </div>
  )
}

function TermList({ title, tone, items }: { title: string; tone: 'check' | 'cross' | 'info'; items: string[] }) {
  const Icon = tone === 'check' ? Check : tone === 'cross' ? X : Info
  return (
    <div className="pp-terms">
      <h3>{title}</h3>
      <ul>
        {items.map((t) => (
          <li key={t} className={`is-${tone}`}>
            <Icon size={15} aria-hidden="true" /> {t}
          </li>
        ))}
      </ul>
    </div>
  )
}

function ExampleColumn({ title, rows, total, highlight = false }: { title: string; rows: [string, string][]; total: string; highlight?: boolean }) {
  return (
    <div className={`pp-col${highlight ? ' is-highlight' : ''}`}>
      <h3>{title}</h3>
      <table>
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label}>
              <th scope="row">{label}</th>
              <td>{value}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">Booking total</th>
            <td>{total}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
