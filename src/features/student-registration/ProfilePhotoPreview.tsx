import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@ftomoda/spectra-design-system";
import { Upload } from "lucide-react";
import { validatePreviewPhoto } from "./photo.ts";

/** Local memory only; selected bytes go solely to the synthetic driver. */
export function ProfilePhotoPreview({ disabled, onChange, initialFile=null }: { readonly disabled: boolean; readonly initialFile?:File|null; readonly onChange:(file:File|null)=>void }) {
  const [file, setFile] = useState<File | null>(initialFile);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null), generation = useRef(0);
  const disabledRef = useRef(disabled); disabledRef.current = disabled;
  const helpId = useId();
  useEffect(() => () => { generation.current++; }, []);
  useEffect(() => {
    if (!file) { setUrl(null); return; }
    const next = URL.createObjectURL(file); setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  async function select(next?: File) {
    if (disabledRef.current || !next) return;
    const attempt = ++generation.current;
    let message: string | undefined;
    try { message = await validatePreviewPhoto(next); } catch { message = "Não foi possível ler a imagem local."; }
    if (attempt !== generation.current || disabledRef.current) return;
    setError(message ?? "");
    if (!message) { setFile(next); onChange(next); }
  }
  return <section className="user-photo" aria-label="Foto de perfil opcional" onDragOver={event => { event.preventDefault(); }} onDrop={event => {
    event.preventDefault(); if (!disabled) void select(event.dataTransfer.files[0]);
  }}>
    <h2>Foto de perfil <span>(opcional)</span></h2>
    <div className="user-photo-dropzone">
      {url ? <img src={url} alt="Prévia local da foto fictícia selecionada" onError={() => { setFile(null); onChange(null); setError("Não foi possível exibir a imagem. Selecione outro PNG ou JPEG."); }} /> : <Upload aria-hidden="true" size={24} />}
      <p>Arraste uma imagem fictícia ou selecione um arquivo.</p>
      <p id={helpId}>PNG ou JPEG, até 2 MB. Prévia somente em memória; nenhum upload.</p>
      <input ref={input} type="file" accept="image/png,image/jpeg" disabled={disabled} aria-label="Foto de perfil fictícia" aria-describedby={helpId} hidden onChange={event => { void select(event.target.files?.[0]); event.target.value = ""; }} />
      <div className="user-photo-actions">
        <Button type="button" variant="secondary" disabled={disabled} onClick={() => input.current?.click()}>{file ? "Substituir imagem" : "Selecionar arquivo"}</Button>
        {file && <Button type="button" variant="tertiary" disabled={disabled} onClick={() => { generation.current++; setFile(null); onChange(null); setError(""); }}>Remover imagem</Button>}
      </div>
      {file && <p className="user-photo-filename">{file.name}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  </section>;
}
