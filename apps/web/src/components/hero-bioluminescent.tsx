"use client";

import { useState } from "react";
import { BioluminescentCanvas, SceneMotionControl } from "@/components/bioluminescent-canvas";

/**
 * The homepage hero's artwork: a drifting jellyfish, and the control that stops it.
 *
 * This is the one moving scene on the site, so it is the one place that holds
 * pause state. WCAG 2.2.2 asks that motion lasting more than five seconds can
 * be stopped; the control is adjacent to the motion it governs rather than
 * parked in the footer, so the reader who wants it does not have to go looking.
 *
 * A client component only because of that state. The frame, the geometry and
 * the copy around it stay server-rendered: nothing here is needed to read the
 * page, and nothing here renders content.
 */
export function HeroBioluminescent() {
  const [paused, setPaused] = useState(false);
  /*
   * A refused 2D context leaves a static poster where the animation was, and a
   * pause for a still picture is the same noise in the tab order that the
   * control already declines to be under reduced motion and forced colors. The
   * scene reports the refusal because the scene is the only thing that can
   * observe it; the decision about the control is made here, where the control
   * is rendered.
   */
  const [unsupported, setUnsupported] = useState(false);

  return (
    <div className="kx-hero-figure">
      <BioluminescentCanvas
        scene="hero"
        className="kx-bio-stage"
        paused={paused}
        onUnsupported={() => setUnsupported(true)}
      />
      {unsupported ? null : <SceneMotionControl paused={paused} onToggle={() => setPaused(!paused)} />}
    </div>
  );
}
