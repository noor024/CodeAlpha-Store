export const parseLines = (text = "") =>
  String(text)
    .split(/\r?\n|,/)
    .map((line) => line.trim())
    .filter(Boolean);

export const parseVariantsText = (text = "") =>
  String(text)
    .split(/\r?\n|\|/)
    .map((part) => part.trim())
    .filter(Boolean)
    .map((line) => {
      const [name, rest] = line.split(":");
      if (!name || !rest) return null;
      const options = rest
        .split(",")
        .map((o) => o.trim())
        .filter(Boolean);
      return options.length ? { name: name.trim(), options } : null;
    })
    .filter(Boolean);

export const formatVariantsText = (variants = []) =>
  (Array.isArray(variants) ? variants : [])
    .map((v) => `${v.name}: ${(v.options || []).join(", ")}`)
    .join("\n");

export const parseSpecsText = (text = "") =>
  String(text)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const idx = line.indexOf(":");
      if (idx <= 0) return null;
      return {
        key: line.slice(0, idx).trim(),
        value: line.slice(idx + 1).trim(),
      };
    })
    .filter((s) => s && s.key && s.value);

export const formatSpecsText = (specs = []) =>
  (Array.isArray(specs) ? specs : []).map((s) => `${s.key}: ${s.value}`).join("\n");
