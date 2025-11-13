import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import "./App.css";

const BASE_URL = "https://nomad-lab.eu/prod/rae/optimade/v1/structures";
const PAGE_LIMIT = 20;

type Material = {
  id?: string;
  type?: string;
  attributes?: any;
  links?: Record<string, string>;
};

export default function App(): JSX.Element {
  const [query, setQuery] = useState("");
  const [providerUrl, setProviderUrl] = useState(BASE_URL);
  const [results, setResults] = useState<Material[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [debouncedQuery, setDebouncedQuery] = useState("");

  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const buildFilter = (q: string) => {
    if (!q) return "";
    const hasDigits = /\d/.test(q);
    if (hasDigits) {
      const escaped = q.replace(/"/g, '\\"');
      return `chemical_formula_reduced="${escaped}"`;
    }
    const tokens = q
      .split(/[^A-Za-z]/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (tokens.length === 0) return "";
    const parts = tokens.map((tok) => `elements HAS "${tok}"`);
    return parts.join(" OR ");
  };

  const fetchMaterials = useCallback(
    async (q: string) => {
      if (!q) return;
      const filter = buildFilter(q);
      if (!filter) return;
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(
          `${providerUrl}?page_limit=${PAGE_LIMIT}&filter=${encodeURIComponent(filter)}`
        );
        if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
        const data = await response.json();
        const items: Material[] = Array.isArray(data.data) ? data.data : [];
        setResults(items);
      } catch (err: any) {
        setError(err?.message ?? "Не удалось подключиться к серверу");
        setResults([]);
      } finally {
        setLoading(false);
      }
    },
    [providerUrl]
  );

  useEffect(() => {
    setResults([]);
    setError(null);
    if (debouncedQuery) fetchMaterials(debouncedQuery);
  }, [debouncedQuery, fetchMaterials]);

  const formatted = useMemo(() => {
    return results.map((r) => {
      const attrs = r.attributes || {};
      const nested = attrs.attributes || {}; 
      const sym = attrs.symmetry || nested.symmetry || {};
      const formula =
        attrs.chemical_formula_reduced ||
        attrs.chemical_formula_descriptive ||
        attrs.chemical_formula_hill ||
        nested.chemical_formula_reduced ||
        nested.chemical_formula_descriptive ||
        nested.chemical_formula_hill ||
        "-";
      const elements =
        attrs.elements ||
        nested.elements ||
        attrs.species_at_sites ||
        nested.species_at_sites ||
        [];
      const lattice =
        attrs.lattice_vectors ||
        nested.lattice_vectors ||
        attrs.lattice ||
        nested.lattice ||
        "-";
      const symmetry =
        sym.space_group_symbol ||
        sym.symbol ||
        attrs.space_group_symbol ||
        nested.space_group_symbol ||
        "-";

      return {
        id: r.id ?? "-",
        type: r.type ?? "-",
        formula,
        elements,
        lattice_vectors: lattice,
        symmetry,
        link:
  r.links?.self ||
  (r.id ? `https://nomad-lab.eu/prod/rae/entries/${r.id}` : ""),
      };
    });
  }, [results]);

  return (
    <div className="app-root">
      <header className="app-header">
        <h1>Material Browser</h1>
      </header>

      <section className="controls">
        <div className="row">
          <input
            ref={inputRef}
            className="search"
            placeholder="Например: SiO2 или Fe"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </section>

      <main className="content">
        {loading && <div className="state">Загрузка…</div>}
        {!loading && error && <div className="state state-error">Ошибка: {error}</div>}
        {!loading && !error && debouncedQuery && results.length === 0 && (
          <div className="state">Не найдено</div>
        )}

        <div className="grid">
          {formatted.map((m, idx) => (
            <article className="card" key={m.id + idx}>
              <div className="card-header">
                <div className="formula">{m.formula}</div>
                <div className="meta">
                  {m.type} / {m.id}
                </div>
              </div>

              <div className="card-body">
                <div className="field">
                  <div className="label">Symmetry</div>
                  <div className="value">{String(m.symmetry)}</div>
                </div>

                <div className="field">
                  <div className="label">Lattice vectors</div>
                  <pre className="value small">
                    {JSON.stringify(m.lattice_vectors, null, 2)}
                  </pre>
                </div>

                <div className="field">
                  <div className="label">Elements</div>
                  <div className="value">{(m.elements || []).join(", ") || "-"}</div>
                </div>
              </div>

              <div className="card-footer">
                {m.link ? (
                  <a href={m.link} target="_blank" rel="noreferrer" className="link">
                    Открыть оригинал
                  </a>
                ) : (
                  <span className="no-link">Ссылка недоступна</span>
                )}
              </div>
            </article>
          ))}
        </div>
      </main>
    </div>
  );
}
