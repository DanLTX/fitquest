import { useEffect, useRef, useState } from "react";
import { createPose, makeCounter, EXERCISES } from "../lib/pose";

const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];

// Practice: counts from the start, "Finish and save" ends it.
// Battle: pass `counting` (false during the countdown, true while live),
// `onReps` for live updates, `children` for the overlay and `footer`.
export default function ExerciseCam({ type, label, onFinish, counting, onReps, children, footer }) {
  const battle = counting !== undefined;
  const live = useRef(!battle);
  const counterRef = useRef(null);
  const frozen = useRef(0); // reps shown before the bell (0) and after time is up
  const repsCb = useRef(onReps);
  useEffect(() => { repsCb.current = onReps; }, [onReps]);
  useEffect(() => {
    if (!battle) return;
    live.current = counting;
    if (counting) { counterRef.current = makeCounter(EXERCISES[type]); frozen.current = 0; } // fresh count at the start bell
  }, [battle, counting, type]);
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [info, setInfo] = useState({ reps: 0, visible: false, angle: null, stage: "up" });
  const [status, setStatus] = useState("Loading the AI coach…");

  useEffect(() => {
    let raf, stream, stopped = false, lastTime = -1;
    counterRef.current = makeCounter(EXERCISES[type]);
    let lastReps = -1;

    (async () => {
      try {
        const pose = await createPose();
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: 640, height: 480 }, audio: false,
        });
        if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
        const v = videoRef.current;
        v.srcObject = stream;
        await v.play();
        setStatus("");
        const cv = canvasRef.current, ctx = cv.getContext("2d");

        const loop = () => {
          if (stopped) return;
          if (v.currentTime !== lastTime) {
            lastTime = v.currentTime;
            const res = pose.detectForVideo(v, performance.now());
            const lm = res.landmarks?.[0];
            cv.width = v.videoWidth; cv.height = v.videoHeight;
            ctx.clearRect(0, 0, cv.width, cv.height);
            if (lm) {
              const r = counterRef.current(lm);
              if (live.current) frozen.current = r.reps;
              setInfo(live.current ? r : { ...r, reps: frozen.current });
              if (live.current && r.reps !== lastReps) { lastReps = r.reps; repsCb.current?.(r.reps); }
              ctx.lineWidth = 6; ctx.lineCap = "round"; ctx.strokeStyle = "rgba(251,169,24,.95)";
              BONES.forEach(([a, b]) => {
                if ((lm[a].visibility ?? 1) < 0.5 || (lm[b].visibility ?? 1) < 0.5) return;
                ctx.beginPath(); ctx.moveTo(lm[a].x * cv.width, lm[a].y * cv.height);
                ctx.lineTo(lm[b].x * cv.width, lm[b].y * cv.height); ctx.stroke();
              });
              ctx.fillStyle = "#fff";
              [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28].forEach((i) => {
                if ((lm[i].visibility ?? 1) < 0.5) return;
                ctx.beginPath(); ctx.arc(lm[i].x * cv.width, lm[i].y * cv.height, 6, 0, 7); ctx.fill();
              });
            } else setInfo((p) => ({ ...p, visible: false }));
          }
          raf = requestAnimationFrame(loop);
        };
        loop();
      } catch (e) {
        setStatus("Camera or AI model error: " + e.message);
      }
    })();

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [type]);

  const { down, up } = EXERCISES[type];
  const depth = info.angle == null ? 0 : Math.max(0, Math.min(1, (up - info.angle) / (up - down)));
  const cue = !info.visible ? "Step back so your whole body fits"
    : info.stage === "down" ? "Good depth. Now push up"
    : depth > 0.6 ? "A little lower" : type === "squat" ? "Squat down" : "Lower your chest";

  return (
    <div className="page">
      <div className="cam-wrap">
        <video ref={videoRef} playsInline muted className="cam" />
        <canvas ref={canvasRef} className="cam-overlay" aria-hidden="true" />
        <div className="cam-top">
          <span className={"cam-pill" + (info.visible && !status ? " ok" : "")}>{status || (info.visible ? "Tracking" : "Looking for you")}</span>
          <span className="cam-pill">{label}</span>
        </div>
        <div className="depth" aria-hidden="true"><i style={{ height: depth * 100 + "%" }} /></div>
        {children}
        <div className="cam-hud">
          <div>
            <div key={info.reps} className={"num cam-reps" + (info.reps ? " bump" : "")} aria-live="polite">{info.reps}</div>
            <div style={{ fontWeight: 700 }}>reps counted</div>
          </div>
          <div className="cam-cue">{status ? "" : cue}</div>
        </div>
      </div>
      {footer ?? (!battle && <button className="btn btn-primary btn-block" onClick={() => onFinish(info.reps)}>Finish and save</button>)}
    </div>
  );
}
