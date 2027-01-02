import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { TerrainReveal } from "@/components/ui/TerrainReveal";

const milestones = [
  {
    label: "01 / Registry",
    count: "03",
    title: "Platforms listed",
    context: "Government Digital Registry",
    records: [
      { name: "IPSAS", detail: "Proposed AI-assisted patent examination and prior art review." },
      { name: "UGADON", detail: "Giving concept designed for mobile money and USSD." },
      { name: "Crop Circles", detail: "Agricultural marketplace designed for USSD and SMS." },
    ],
    boundary: "Registry listing does not constitute government procurement or endorsement.",
  },
  {
    label: "02 / Tender record",
    count: "02",
    title: "Tenders won",
    context: "Awarded opportunities",
    records: [
      { name: "PLU Dashboard", detail: "Tender won." },
      { name: "XELRA by Dreniak", detail: "Tender won. Pre-production." },
    ],
    boundary: "Tender result; contract signature and delivery are separate milestones.",
  },
  {
    label: "03 / Relationships",
    count: "03",
    title: "Partners",
    context: "Working relationships",
    records: [
      { name: "Dreniak", detail: "Partner." },
      { name: "NK Udada Foundation", detail: "IT work delivered by VAIS." },
      { name: "Sawi Mara", detail: "Partner." },
    ],
    boundary: "Company-stated relationships, not institutional endorsements.",
  },
] as const;

const development = [
  {
    name: "UGEMS",
    stage: "Showcase submission",
    detail: "Phase 1 foundation for offline-first school management, submitted to the Government Digital Registry Showcase. Deployment is unverified. Not counted among the three registry listings above.",
  },
  {
    name: "Finny",
    stage: "Hackathon submission",
    detail: "A co-developed lending prototype designed for USSD access on feature phones, submitted to the BoU@60 Hackathon. The MVP simulates USSD sessions. Launch planned for 2027.",
  },
  {
    name: "PL-Meta",
    stage: "Developed · not submitted",
    detail: "Designed to turn phone video of physical processes into measured process data. Developed for the Meta Global AI Developer Hackathon, but not submitted.",
  },
] as const;

export function TrackRecord() {
  return (
    <section className="track-record section-space" id="track-record" aria-labelledby="track-record-heading">
      <div className="studio-container">
        <TerrainReveal>
          <div className="section-heading track-record-heading">
            <div>
              <p className="eyebrow">The record / Since 2021</p>
              <h2 id="track-record-heading">Work that is <span className="serif-accent">taking shape.</span></h2>
            </div>
            <p>Milestones across Uganda’s institutional and community technology landscape. Company-reported as of 1 January 2027.</p>
          </div>
        </TerrainReveal>
        <div className="track-record-grid">
          {milestones.map(({ label, count, title, context, records, boundary }) => (
            <article className="track-record-card" key={label}>
              <p className="eyebrow track-record-label">{label}</p>
              <div className="track-record-metric">
                <span className="track-record-count">{count}</span>
                <h3>{title}</h3>
              </div>
              <p className="track-record-context">{context}</p>
              <ul className="track-record-list">
                {records.map(({ name, detail }) => (
                  <li key={name}>
                    <strong>{name}</strong>
                    <span>{detail}</span>
                  </li>
                ))}
              </ul>
              <p className="track-record-boundary">{boundary}</p>
            </article>
          ))}
        </div>
        <div className="track-record-development" aria-labelledby="development-heading">
          <div className="track-record-development-heading">
            <p className="eyebrow">Development &amp; participation</p>
            <h3 id="development-heading">Beyond the milestones</h3>
          </div>
          <ul className="track-record-developments">
            {development.map(({ name, stage, detail }) => (
              <li key={name}>
                <div><p className="eyebrow">{stage}</p><h4>{name}</h4></div>
                <p>{detail}</p>
              </li>
            ))}
          </ul>
        </div>
        <div className="track-record-end">
          <p>We distinguish a design, a submission, an awarded opportunity and an implementation because each represents a different stage of work.</p>
          <Link href="/work" className="text-link">Explore the portfolio <ArrowUpRight size={17} aria-hidden="true" /></Link>
        </div>
      </div>
    </section>
  );
}
