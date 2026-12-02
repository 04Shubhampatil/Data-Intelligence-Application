"use client";

import { useEffect, useState } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { Eye, RotateCcw, RotateCw, RefreshCw, X, ZoomIn, ZoomOut } from "lucide-react";
import { cn } from "cn";

/**
 * Keeps a local, in-browser preview link (blob:) for a chosen file and frees it when the file
 * changes or the field goes away. Nothing is uploaded until the form is submitted.
 */
export function useFilePreview() {
  const [file, setFile] = useState<File | undefined>();
  const [url, setUrl] = useState<string | undefined>();
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  function pick(f: File | undefined) {
    setFile(f);
    setUrl(f ? URL.createObjectURL(f) : undefined);
  }
  return { file, url, pick };
}

const isPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);

function ToolButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="grid size-9 place-items-center rounded-md text-foreground hover:bg-muted">
      {children}
    </button>
  );
}

/** "View" button that opens the chosen file in a dialog (images: rotate and zoom; PDFs: the browser's viewer). */
export function ViewFileButton({ file, url, label, className }: { file?: File; url?: string; label: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [rotate, setRotate] = useState(0);
  const [zoom, setZoom] = useState(1);
  if (!file || !url) return null;
  const reset = () => {
    setRotate(0);
    setZoom(1);
  };
  const pdf = isPdf(file);
  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) reset();
      }}
    >
      <DialogPrimitive.Trigger asChild>
        <button type="button" className={cn("inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline", className)}>
          <Eye className="size-4" /> View
        </button>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 data-open:animate-in data-open:fade-in-0" />
        <DialogPrimitive.Content className="fixed left-1/2 top-1/2 z-50 flex h-[85vh] w-[min(1000px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-xl bg-card shadow-2xl outline-none">
          <div className="flex items-center justify-between gap-3 border-b px-4 py-2">
            <div className="min-w-0">
              <DialogPrimitive.Title className="truncate text-sm font-semibold">{label}</DialogPrimitive.Title>
              <DialogPrimitive.Description className="truncate text-xs text-muted-foreground">
                {file.name} · {(file.size / 1024).toFixed(0)} KB · not uploaded yet
              </DialogPrimitive.Description>
            </div>
            <div className="flex items-center gap-1">
              {!pdf && (
                <div className="mr-2 flex items-center gap-0.5 rounded-lg border bg-card p-0.5 shadow-sm">
                  <ToolButton label="Rotate left" onClick={() => setRotate((r) => r - 90)}><RotateCcw className="size-4" /></ToolButton>
                  <ToolButton label="Rotate right" onClick={() => setRotate((r) => r + 90)}><RotateCw className="size-4" /></ToolButton>
                  <ToolButton label="Zoom out" onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.25).toFixed(2)))}><ZoomOut className="size-4" /></ToolButton>
                  <ToolButton label="Zoom in" onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))}><ZoomIn className="size-4" /></ToolButton>
                  <ToolButton label="Reset" onClick={reset}><RefreshCw className="size-4" /></ToolButton>
                </div>
              )}
              <DialogPrimitive.Close aria-label="Close" className="grid size-9 place-items-center rounded-full hover:bg-muted">
                <X className="size-5" />
              </DialogPrimitive.Close>
            </div>
          </div>
          {pdf ? (
            <iframe src={url} title={label} className="min-h-0 flex-1 bg-muted" />
          ) : (
            <div className="grid min-h-0 flex-1 place-items-center overflow-auto bg-muted/40 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element -- local blob preview of a file that is not uploaded yet */}
              <img
                src={url}
                alt={label}
                style={{ transform: `rotate(${rotate}deg) scale(${zoom})` }}
                className="max-h-full max-w-full object-contain transition-transform duration-200"
              />
            </div>
          )}
          {!pdf && <p className="border-t py-1.5 text-center text-xs text-muted-foreground">{Math.round(zoom * 100)}%</p>}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
