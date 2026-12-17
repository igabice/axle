import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BadgeCheck,
  CircleCheck,
  ClipboardCheck,
  Eye,
  FileOutput,
  FileText,
  Gauge,
  HardHat,
  ImagePlus,
  PenLine,
  ScanLine,
  Search,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/**
 * Two image slots wait for real photos. To fill one, put the file in
 * `web/public/about/` and set the path below, e.g. '/about/workshop.jpg'.
 * Until then the slot draws a dashed placeholder.
 */
const HERO_IMAGE: string | undefined = undefined;
const FORM_IMAGE: string | undefined = undefined;

interface RoleEntry {
  name: string;
  icon: LucideIcon;
  access: string;
  work: string;
}

const ROLES: RoleEntry[] = [
  {
    name: 'Operator',
    icon: HardHat,
    access: 'Floor tablet, badge and PIN',
    work: 'Opens the sheet, scans axle serials, enters readings and submits the sheet at the end of the shift.',
  },
  {
    name: 'Supervisor',
    icon: ClipboardCheck,
    access: 'Floor tablet and office',
    work: 'Records like an operator, then reviews and voids sheets. The supervisor cannot change the audit trail.',
  },
  {
    name: 'Quality',
    icon: BadgeCheck,
    access: 'Office',
    work: 'Signs sheets as reviewed or approved, voids a sheet with a reason, reads the audit trail, and manages people and their roles.',
  },
  {
    name: 'Quality engineer',
    icon: Gauge,
    access: 'Office',
    work: 'Reads records and process data. Does not enter or sign a sheet.',
  },
  {
    name: 'Customer auditor',
    icon: Eye,
    access: 'Office, read only',
    work: 'Reads records, the audit trail and the PDF/A copy. Changes nothing.',
  },
  {
    name: 'Administrator',
    icon: Settings,
    access: 'Office',
    work: 'Manages people, roles and the controlled form library. Does not record or sign sheets for others.',
  },
];

interface StepEntry {
  icon: LucideIcon;
  title: string;
  body: string;
}

const STEPS: StepEntry[] = [
  {
    icon: FileText,
    title: 'Open a sheet',
    body: 'The operator enters the date, the shift, their initial and the wheelset size. The sheet covers one shift.',
  },
  {
    icon: ClipboardCheck,
    title: 'Record three groups of ten axles',
    body: 'The sheet holds 30 axles in three groups. Each group has one full check and nine follower axles.',
  },
  {
    icon: ScanLine,
    title: 'Position 1: full check',
    body: 'Scan the axle serial, then enter every reading the form asks for. The app compares each value with the limits for that axle and marks it pass or fail.',
  },
  {
    icon: CircleCheck,
    title: 'Positions 2 to 10: follower check',
    body: 'Scan the serial and record one summary verdict. No separate readings are needed.',
  },
  {
    icon: FileOutput,
    title: 'Submit the sheet',
    body: 'Submit closes the sheet for the shift. The readings stop changing and the app stores a hash of the record.',
  },
  {
    icon: PenLine,
    title: 'Review and approve',
    body: 'A supervisor reviews the sheet. Quality approves it. Each signature stores the name, the role, the time and the hash at signing.',
  },
  {
    icon: Search,
    title: 'Keep and share the record',
    body: 'The approved sheet exports as a PDF/A copy of both form pages. Any axle serial can be looked up later.',
  },
];

/** A slot that shows a photo, or a dashed placeholder until a photo is set. */
function ImageSlot({
  src,
  label,
  hint,
  className,
}: {
  src?: string;
  label: string;
  hint: string;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);
  const showImage = Boolean(src) && !broken;

  return (
    <figure className={`image-slot ${showImage ? 'has-image' : 'is-empty'} ${className ?? ''}`}>
      {showImage ? (
        <img src={src} alt={label} onError={() => setBroken(true)} />
      ) : (
        <div className="image-slot-fill">
          <span className="image-slot-icon" aria-hidden="true">
            <ImagePlus size={20} strokeWidth={1.5} />
          </span>
          <span className="image-slot-label">{label}</span>
          <span className="image-slot-hint">{hint}</span>
        </div>
      )}
    </figure>
  );
}

export default function About() {
  return (
    <div className="about-page">
      <header className="about-bar">
        <Link to="/login" className="side-brand about-brand">
          <span className="brand-mark" aria-hidden="true">
            QA
          </span>
          <span>
            <span className="brand-name">Axle Manager</span>
            <span className="brand-sub">Quality records · QAF 7.1</span>
          </span>
        </Link>
        <Link to="/login" className="button small">
          Sign in
        </Link>
      </header>

      <main className="about-wrap">
        <section className="about-hero">
          <div className="about-hero-text">
            <p className="about-eyebrow">
              <FileText size={12} strokeWidth={1.75} aria-hidden="true" />
              Form QAF 7.1-A31
            </p>
            <h1>Axle inspection records, held as data</h1>
            <p className="about-lede">
              Axle Manager replaces the paper axle inspection sheet at Ronsco. Operators record the
              measurements on a tablet at the machine. The app judges each value, keeps the shift
              record safe, and gives supervisors, quality and customers one place to review and sign
              it.
            </p>
            <div className="hero-tags">
              <span className="hero-tag">
                <ShieldCheck size={13} strokeWidth={1.75} aria-hidden="true" />
                Locked after submit
              </span>
              <span className="hero-tag">
                <ScanLine size={13} strokeWidth={1.75} aria-hidden="true" />
                Serial at the axle
              </span>
              <span className="hero-tag">
                <FileOutput size={13} strokeWidth={1.75} aria-hidden="true" />
                PDF/A export
              </span>
            </div>
          </div>

          <div className="hero-art">
            <ImageSlot
              src={HERO_IMAGE}
              label="Workshop photo"
              hint="The axle line, or an operator at the inspection bench"
            />
          </div>
        </section>

        <section className="about-section" aria-labelledby="about-what">
          <h2 id="about-what">
            <Gauge size={14} strokeWidth={1.75} aria-hidden="true" />
            What the app does
          </h2>
          <div className="about-grid">
            <article className="panel about-card">
              <span className="icon-tile" aria-hidden="true">
                <FileText size={18} strokeWidth={1.75} />
              </span>
              <h3>One controlled form</h3>
              <p>
                The app holds the controlled QAF 7.1-A31 form: its fields, its readings and its
                tolerance limits. Every sheet uses the same stored version, so two shifts cannot
                measure against different rules.
              </p>
            </article>
            <article className="panel about-card">
              <span className="icon-tile" aria-hidden="true">
                <Gauge size={18} strokeWidth={1.75} />
              </span>
              <h3>Judged at the point of entry</h3>
              <p>
                Each reading is checked against the limit for that axle as the operator types it. A
                fail is visible at once, not found later at the desk.
              </p>
            </article>
            <article className="panel about-card">
              <span className="icon-tile" aria-hidden="true">
                <ShieldCheck size={18} strokeWidth={1.75} />
              </span>
              <h3>A record that does not change</h3>
              <p>
                A submitted sheet is locked. Signatures and edits are kept in an audit trail with
                the person, the time and the hash of the record.
              </p>
            </article>
          </div>
        </section>

        <section className="about-section" aria-labelledby="about-who">
          <h2 id="about-who">
            <BadgeCheck size={14} strokeWidth={1.75} aria-hidden="true" />
            Who uses it
          </h2>
          <p className="about-note">
            Each person holds one or more roles. A role grants a set of tasks, and the app hides or
            refuses what the role cannot do.
          </p>
          <table className="table about-roles">
            <thead>
              <tr>
                <th>Role</th>
                <th>Access</th>
                <th>Work on a record</th>
              </tr>
            </thead>
            <tbody>
              {ROLES.map((role) => {
                const Icon = role.icon;
                return (
                  <tr key={role.name}>
                    <td>
                      <span className="role-cell">
                        <span className="role-icon" aria-hidden="true">
                          <Icon size={14} strokeWidth={1.75} />
                        </span>
                        {role.name}
                      </span>
                    </td>
                    <td className="muted small">{role.access}</td>
                    <td>{role.work}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>

        <section className="about-band">
          <ImageSlot
            src={FORM_IMAGE}
            label="The paper form"
            hint="Photo of the controlled QAF 7.1-A31 sheet, as it hangs at the machine"
            className="band-slot"
          />
        </section>

        <section className="about-section" aria-labelledby="about-how">
          <h2 id="about-how">
            <ScanLine size={14} strokeWidth={1.75} aria-hidden="true" />
            How an axle is recorded
          </h2>
          <ol className="about-steps">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <li key={step.title}>
                  <div className="step-head">
                    <span className="step-icon" aria-hidden="true">
                      <Icon size={15} strokeWidth={1.75} />
                    </span>
                    <span className="step-title">{step.title}</span>
                  </div>
                  <p className="step-body">{step.body}</p>
                </li>
              );
            })}
          </ol>
          <p className="about-note">
            A failed reading does not stop the shift. It is kept with the other readings, marked in
            red on the sheet, and shown in the review queue and the insights page.
          </p>
        </section>

        <footer className="about-foot">
          <p className="hint">
            Ronsco Inc. · QAF 7.1-A31 axle inspection record · This page needs no sign-in.
          </p>
          <Link to="/login" className="row-link">
            Sign in to the app
          </Link>
        </footer>
      </main>
    </div>
  );
}
