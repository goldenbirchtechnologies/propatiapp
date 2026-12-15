"use client";

import { useTranslations } from 'next-intl';
import Link from "next/link";
import { ArrowLeft, RotateCcw } from "lucide-react";
import e from "../../_components/editorial.module.css";
import s from "./profile.module.css";

export default function AgentProfileError({ reset }: { reset: () => void }) {
  const copyText = useTranslations();

  return (
    <div className={e.page}>
      <section className={e.hero}>
        <div className={e.wrap}>
          <div className="py-20 md:w-1/2">
            <p className={e.kicker}>{copyText('workspace.agentDirectory')}</p>
            <h2 className="my-5" role="alert">
              We couldn’t load this profile.
            </h2>
            <p className={e.intro}>{copyText('discovery.tryAgainInAMomentOrReturnToThe')}</p>
            <div className={e.actions}>
              <button type="button" onClick={reset} className={e.button}>
                <RotateCcw size={16} />
                {copyText('common.tryAgain')}
              </button>
              <Link href="/find-agent" className={e.link}>
                <ArrowLeft size={16} />
                {copyText('discovery.backToDirectory')}
              </Link>
            </div>
          </div>
        </div>
        <div aria-hidden className={`${e.scene} ${s.home}`} />
      </section>
    </div>
  );
}
