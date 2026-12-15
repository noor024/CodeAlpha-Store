import { useState } from "react";
import { ImagePlus } from "lucide-react";
import { compressProductImage } from "../utils/imageUpload";

export default function ImagePicker({ value = "", onChange }) {
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const chooseImage = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try { setWorking(true); setError(""); onChange(await compressProductImage(file)); }
    catch (uploadError) { setError(uploadError.message || "Could not process image."); }
    finally { setWorking(false); event.target.value = ""; }
  };
  return <div className="image-picker">
    <label className="image-picker-upload"><ImagePlus size={17} />{working ? "Optimizing image..." : value.startsWith("data:image/") ? "Replace uploaded image" : "Upload product image"}<input type="file" accept="image/*" onChange={chooseImage} disabled={working} /></label>
    <label className="image-picker-url">Or image URL<input type="url" value={value.startsWith("data:image/") ? "" : value} onChange={(event) => onChange(event.target.value)} placeholder="https://..." /></label>
    {value && <img className="image-picker-preview" src={value} alt="Product preview" />}
    {error && <small role="alert">{error}</small>}
  </div>;
}
