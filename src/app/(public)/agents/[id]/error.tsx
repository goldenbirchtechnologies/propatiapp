"use client";

import Link from "next/link";
import { ArrowLeft, RotateCcw } from "lucide-react";
import e from "../../_components/editorial.module.css";
import s from "./profile.module.css";

export default function AgentProfileError({ reset }: { reset: () => void }) {
  return (
    <div className={e.page}>
      <section className={e.hero}>
        <div className={e.wrap}>
          <div className="py-20 md:w-1/2">
            <p className={e.kicker}>Agent directory</p>
            <h2 className="my-5" role="alert">
              We couldn’t load this profile.
            </h2>
            <p className={e.intro}>Try again in a moment or return to the agent directory.</p>
            <div className={e.actions}>
              <button type="button" onClick={reset} className={e.button}>
                <RotateCcw size={16} />
                Try again
              </button>
              <Link href="/find-agent" className={e.link}>
                <ArrowLeft size={16} />
                Back to directory
              </Link>
            </div>
          </div>
        </div>
        <div aria-hidden className={`${e.scene} ${s.home}`} />
      </section>
    </div>
  );
}
