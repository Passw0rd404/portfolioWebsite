"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { GradientText } from "@/components/animations";

const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
const CV_WIDTH = 794;

function ScaledCv() {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(1);
  const [frameHeight, setFrameHeight] = useState(1000);
  const [height, setHeight] = useState(1000);

  const fit = useCallback(() => {
    const container = box.current;
    const iframe = frame.current;
    if (!container || !iframe) return;

    const document = iframe.contentDocument;
    if (!document) return;

    let previewStyle = document.getElementById("cv-preview-style");
    if (!previewStyle) {
      previewStyle = document.createElement("style");
      previewStyle.id = "cv-preview-style";
      previewStyle.textContent =
        "html, body { margin: 0 !important; background: transparent !important; } .page { margin: 0 auto !important; box-shadow: none !important; }";
      document.head.append(previewStyle);
    }

    const nextScale = Math.min(1, container.clientWidth / CV_WIDTH);
    const nextHeight = document.querySelector<HTMLElement>(".page")?.scrollHeight ?? 1000;
    setScale(nextScale);
    setFrameHeight(nextHeight);
    setHeight(nextHeight * nextScale);
  }, []);

  useEffect(() => {
    const container = box.current;
    if (!container) return;

    const observer = new ResizeObserver(fit);
    observer.observe(container);
    fit();
    return () => observer.disconnect();
  }, [fit]);

  return (
    <div
      ref={box}
      className="mx-auto w-full max-w-[794px] overflow-hidden"
      style={{ height }}
    >
      <iframe
        ref={frame}
        title="CV preview"
        src={`${base}/Abdullah_Sameh_DevOps_CV.html`}
        onLoad={fit}
        width={CV_WIDTH}
        height={frameHeight}
        className="block origin-top-left border-0"
        style={{ transform: `scale(${scale})`, transformOrigin: "top left" }}
      />
    </div>
  );
}

export function CvSection() {
  return (
    <section className="py-20 bg-muted/50 grid-bg">
      <div className="container mx-auto px-4">
        <div className="text-center mb-12">
          <h2 className="text-3xl md:text-4xl font-bold mb-4">
            My <GradientText>CV</GradientText>
          </h2>
          <p className="text-muted-foreground text-lg max-w-2xl mx-auto">
            A quick look at my experience, projects, and certifications
          </p>
        </div>

        <ScaledCv />

        <div className="mt-8 text-center">
          <a
            href={`${base}/Abdullah_Sameh_DevOps_CV.pdf`}
            download="Abdullah_Sameh_DevOps_CV.pdf"
            className="inline-flex items-center gap-2 rounded-md border bg-background px-6 py-3 text-sm font-medium transition-all hover:bg-primary/10 hover:text-primary hover:border-primary/50"
          >
            <Download className="h-4 w-4" />
            Download CV (PDF)
          </a>
        </div>
      </div>
    </section>
  );
}
