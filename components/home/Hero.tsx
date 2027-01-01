import Image from "next/image";
import Link from "next/link";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import { SignalField } from "@/components/ui/SignalField";
export function Hero() {
  return (
    <section className="intelligence-hero">
      <div className="hero-art">
        <Image
          src="/images/design/intelligence-strata.webp"
          alt="An original sculptural landscape of obsidian strata opening around a luminous mineral seam"
          fill
          priority
          sizes="100vw"
          className="hero-landscape"
        />
      </div>
      <div className="hero-shade" />
      <SignalField controls />
      <div className="studio-container hero-inner">
        <div className="hero-topline eyebrow">
          <span>
            <i className="availability-dot" /> Independent thinking. Applied
            intelligence.
          </span>
          <span className="hero-edition">Kampala, Uganda / 00.3476° N</span>
        </div>
        <div className="hero-copy commercial-hero-copy">
          <p className="eyebrow hero-label">
            VAIS / Applied intelligence systems
          </p>
          <h1>
            Intelligent systems
            <br />
            <span className="serif-accent">for complex organisations.</span>
          </h1>
          <p className="hero-description">
            We design resilient software, data infrastructure and applied AI
            around the way organisations actually work. From field operations
            to institutional decisions, we help turn fragmented processes into
            dependable, human-centred systems.
          </p>
          <div className="hero-actions">
            <Link href="/contact" className="studio-button mint-button">
              Discuss your workflow <ArrowUpRight size={18} aria-hidden="true" />
            </Link>
            <Link href="/work" className="hero-secondary">
              Explore our work <ArrowUpRight size={16} aria-hidden="true" />
            </Link>
          </div>
        </div>
        <div className="hero-bottom">
          <a href="#approach" className="eyebrow hero-scroll">
            <span className="scroll-icon">
              <ArrowDown size={16} />
            </span>{" "}
            Discover what lies beneath
          </a>
          <span className="hero-art-note eyebrow">
            Rooted in Kampala
            <br />
            <span>Complexity → clarity</span>
          </span>
        </div>
      </div>
      <span className="hero-edge-label eyebrow" aria-hidden="true">
        Intelligence, shaped by reality.
      </span>
    </section>
  );
}
