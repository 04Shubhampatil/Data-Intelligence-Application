"use client";

import { createContext, useEffect, useRef, useState } from "react";
import type { DraftSaveResult } from "@/server/services/application-draft.service";

export const DraftFieldsContext = createContext<{
  fields: Record<string, string>;
  files: Record<string, string>;
  removeFile: (name: string) => void;
} | null>(null);

export type WizardDraft = {
  fields: Record<string, string>;
  files: Record<string, string>;
  aadhaar?: string;
  percent: number;
  revision: number;
  save: (revision: number, data: FormData) => Promise<DraftSaveResult>;
};

export function useApplicationDraft(draft: WizardDraft | undefined, form: React.RefObject<HTMLFormElement | null>) {
  const [saved, setSaved] = useState<Pick<WizardDraft, "percent" | "files" | "aadhaar"> | undefined>(() => draft);
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const revision = useRef(draft?.revision ?? 0);
  const previousFiles = useRef(new Map<string, File>());
  const removedFiles = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const dirty = useRef(false);
  const inFlight = useRef<Promise<boolean> | null>(null);

  async function persist() {
    if (!draft || !form.current) return true;
    setSaving(true);
    setMessage("");
    try {
      while (dirty.current) {
        dirty.current = false;
        const data = new FormData(form.current);
        const fileInputs = Array.from(form.current.querySelectorAll<HTMLInputElement>("input[type=file]"));
        const sent = new Map<string, File>();
        for (const input of fileInputs) {
          data.delete(input.name);
          const file = input.files?.[0];
          if (file?.size && file !== previousFiles.current.get(input.name)) {
            sent.set(input.name, file);
            data.set(input.name, file);
          }
        }
        const removed = [...removedFiles.current];
        for (const name of removed) data.append("removeFile", name);
        const result = await draft.save(revision.current, data);
        if ("error" in result) {
          dirty.current = true;
          setMessage(result.error);
          return false;
        }
        revision.current = result.revision;
        for (const [name, file] of sent) {
          if (!result.uploadErrors[name]) previousFiles.current.set(name, file);
        }
        for (const name of removed) removedFiles.current.delete(name);
        setSaved(result);
        const uploadError = Object.entries(result.uploadErrors)[0];
        if (uploadError) {
          const [field, error] = uploadError;
          dirty.current = true;
          setMessage("Draft answers saved. Could not save " + (sent.get(field)?.name ?? "an attachment") + ". " + error);
          return false;
        }
        setMessage("Draft saved");
      }
      return true;
    } catch {
      dirty.current = true;
      setMessage("The draft could not be saved. Check your connection and retry.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function flush() {
    clearTimeout(timer.current);
    if (inFlight.current) return inFlight.current;
    if (!dirty.current) return true;
    inFlight.current = persist().finally(() => { inFlight.current = null; });
    return inFlight.current;
  }

  function changed() {
    if (!draft) return;
    dirty.current = true;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { void flush(); }, 500);
  }

  function removeFile(name: string) {
    const input = form.current?.elements.namedItem(name);
    if (input instanceof HTMLInputElement) input.value = "";
    previousFiles.current.delete(name);
    removedFiles.current.add(name);
    setSaved((value) => {
      if (!value) return value;
      const files = { ...value.files };
      delete files[name];
      return { ...value, files };
    });
  }

  const enabled = !!draft;
  useEffect(() => {
    function beforeUnload(event: BeforeUnloadEvent) {
      if (dirty.current || inFlight.current) {
        event.preventDefault();
        event.returnValue = "";
      }
    }
    if (enabled) window.addEventListener("beforeunload", beforeUnload);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      clearTimeout(timer.current);
    };
  }, [enabled]);

  return { saved, message, saving, changed, flush, removeFile, revision };
}
