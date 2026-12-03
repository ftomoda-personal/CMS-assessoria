import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@ftomoda/spectra-design-system";
import { validatePreviewPhoto } from "../student-registration/photo.ts";
import type { LocalPhoto } from "./edit.ts";

/** Existing validator, new controlled composition to support an initial photo. */
export function EditPhoto({ value, disabled, onChange }: { value: LocalPhoto; disabled: boolean; onChange: (photo: LocalPhoto) => void }) {
  const [url, setUrl] = useState<string | null>(typeof value === "string" ? value : null);
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  const input = useRef<HTMLInputElement>(null), generation = useRef(0), liveDisabled = useRef(disabled);
  liveDisabled.current = disabled;
  const help = useId();
  useEffect(() => () => { generation.current++; }, []);
  useEffect(() => {
    generation.current++; setReading(false);
    if (!(value instanceof File)) { setUrl(value); return; }
    const next = URL.createObjectURL(value); setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [value]);
  async function select(file?: File) {
    if (!file || disabled) return;
    const attempt = ++generation.current; setReading(true);
    let message: string | undefined;
    try {
      message = await validatePreviewPhoto(file);
      if (!message) {
        const next = URL.createObjectURL(file);
        try { await new Promise<void>((resolve, reject) => { const img = new Image(); img.onload = () => resolve(); img.onerror = () => reject(new Error("decode")); img.src = next; }); }
        finally { URL.revokeObjectURL(next); }
      }
    } catch { message = "Não foi possível decodificar a imagem. A foto anterior foi preservada."; }
    if (attempt !== generation.current) return;
    setReading(false); if (liveDisabled.current) return;
    setError(message ?? ""); if (!message) onChange(file);
  }
  return <section className="edit-photo" aria-label="Foto do usuário" aria-busy={reading}
    onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); void select(event.dataTransfer.files[0]); }}>
    <h2>Foto <span>(opcional)</span></h2>
    <div className="edit-photo-preview">
      {url ? <img src={url} alt="Foto sintética do usuário" /> : <p>Sem foto</p>}
      <div><p>{value instanceof File ? value.name : value ? "Foto sintética existente" : "Selecione uma imagem fictícia"}</p>
        <p id={help}>PNG ou JPEG, até 2 MiB. Prévia local.</p></div>
      <input ref={input} type="file" hidden accept="image/png,image/jpeg" disabled={disabled || reading} aria-label="Selecionar foto fictícia" aria-describedby={help}
        onChange={event => { void select(event.target.files?.[0]); event.target.value = ""; }} />
      <div className="edit-photo-actions"><Button type="button" size="sm" variant="tertiary" disabled={disabled || reading} onClick={() => input.current?.click()}>{value ? "Trocar arquivo" : "Selecionar arquivo"}</Button>
        {value && <Button type="button" size="sm" variant="tertiary" disabled={disabled || reading} onClick={() => { generation.current++; setError(""); onChange(null); }}>Remover foto</Button>}</div>
    </div>
    {reading && <p role="status">Verificando imagem local…</p>}{error && <p role="alert">{error}</p>}
  </section>;
}
