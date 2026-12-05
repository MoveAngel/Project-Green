import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DistrictMetadata, DistrictRankingItem } from '@/api/types';
import { CHART } from '@/lib/palette';
import { formatAreaKm2, formatIdNumber } from '@/lib/format';
import { usePrefersReducedMotion } from '@/hooks/useUtils';

interface Row {
  key: string;
  label: string;
  nama: string;
  kode: string;
  value: number | null;
  selected: boolean;
  separator: boolean;
}

const ROW_H = 28; // bar 20 + gap 8 (§9.3)

/**
 * Main chart (§9.3): Top 10 by area, neutral bars with the selection in accent, dashed reference at the
 * regency average. TD-07: a selection outside the Top 10 is appended as an 11th row after a separator.
 */
export function TopDistrictsBarChart({
  top10,
  selected,
  average,
}: {
  top10: DistrictRankingItem[];
  selected: DistrictMetadata | null;
  average: number;
}) {
  const reduced = usePrefersReducedMotion();
  // animate on first mount only (§9.3); later selection changes swap instantly
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setSettled(true), 400);
    return () => window.clearTimeout(t);
  }, []);
  const animate = !settled && !reduced;

  const rows: Row[] = top10.map((d) => ({
    key: d.slug,
    label: `${d.rank}. ${d.nama}`,
    nama: d.nama,
    kode: d.kode,
    value: d.luasKm2,
    selected: d.slug === selected?.slug,
    separator: false,
  }));
  const outside = selected && !top10.some((d) => d.slug === selected.slug);
  if (selected && outside) {
    rows.push(
      { key: '__sep', label: '', nama: '', kode: '', value: null, selected: false, separator: true },
      {
        key: selected.slug,
        label: `${selected.rank}. ${selected.nama}`,
        nama: selected.nama,
        kode: selected.kode,
        value: selected.luasKm2,
        selected: true,
        separator: false,
      },
    );
  }
  const max = Math.max(...rows.map((r) => r.value ?? 0), average);
  const height = Math.max(360, rows.length * ROW_H + 48);
  const byKey = new Map(rows.map((r) => [r.key, r]));
  const leader = top10[0];
  const summary = leader
    ? `${leader.nama} terluas dengan ${formatAreaKm2(leader.luasKm2)}${selected ? `; ${selected.nama} peringkat ${selected.rank} dengan ${formatAreaKm2(selected.luasKm2)}` : ''}`
    : '10 kecamatan terluas';

  return (
    <div>
      <div role="img" aria-label={summary} style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            layout="vertical"
            data={rows}
            margin={{ top: 24, right: 48, bottom: 8, left: 0 }}
            barSize={20}
            barCategoryGap={8}
          >
            <CartesianGrid horizontal vertical={false} stroke={CHART.grid} strokeWidth={1} />
            <XAxis type="number" hide domain={[0, Math.ceil(max * 1.04)]} />
            <YAxis
              type="category"
              dataKey="key"
              width={168}
              axisLine={false}
              tickLine={false}
              interval={0}
              tick={(props: { x: number; y: number; payload: { value: string } }) => {
                const r = byKey.get(props.payload.value);
                if (!r) return <g />;
                if (r.separator) {
                  return (
                    <line x1={8} x2={2000} y1={props.y} y2={props.y} stroke={CHART.ink3} strokeOpacity={0.4} strokeDasharray="4 4" />
                  );
                }
                return (
                  <text
                    x={props.x - 8}
                    y={props.y}
                    dy={4}
                    textAnchor="end"
                    fill={CHART.ink1}
                    fontSize={13}
                    fontWeight={r.selected ? 500 : 400}
                    fontFamily="IBM Plex Sans, system-ui, sans-serif"
                    style={{ fontVariantNumeric: 'tabular-nums' }}
                  >
                    {r.label}
                  </text>
                );
              }}
            />
            <ReferenceLine
              x={average}
              stroke={CHART.ink2}
              strokeWidth={1}
              strokeDasharray="4 4"
              ifOverflow="extendDomain"
              label={{ value: `rata-rata ${formatIdNumber(average)}`, position: 'top', fill: CHART.ink3, fontSize: 12 }}
            />
            <Tooltip
              cursor={{ fill: CHART.ink1, fillOpacity: 0.04 }}
              isAnimationActive={false}
              content={({ active, payload }) => {
                const r = payload?.[0]?.payload as Row | undefined;
                if (!active || !r || r.separator || r.value === null) return null;
                return (
                  <div className="rounded-control border border-hairline bg-surface px-3 py-2 shadow-float">
                    <p className="text-body font-medium text-ink-1">{r.nama}</p>
                    <p className="text-meta text-ink-3">
                      {r.kode} · {formatAreaKm2(r.value)}
                    </p>
                  </div>
                );
              }}
            />
            <Bar
              dataKey="value"
              radius={[0, 4, 4, 0]}
              isAnimationActive={animate}
              animationDuration={320}
              animationEasing="ease-out"
            >
              {rows.map((r) => (
                <Cell key={r.key} fill={r.selected ? CHART.accent : CHART.neutral} />
              ))}
              <LabelList
                dataKey="value"
                position="right"
                offset={8}
                formatter={(v: number | null) => (v === null || v === undefined ? '' : formatIdNumber(v))}
                style={{ fontSize: 12, fill: CHART.ink3, fontVariantNumeric: 'tabular-nums' }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <table className="sr-only">
        <caption>10 kecamatan terluas dalam km²</caption>
        <thead>
          <tr>
            <th scope="col">Peringkat</th>
            <th scope="col">Kecamatan</th>
            <th scope="col">Luas</th>
          </tr>
        </thead>
        <tbody>
          {rows
            .filter((r) => !r.separator)
            .map((r) => (
              <tr key={r.key}>
                <td>{r.label.split('.')[0]}</td>
                <td>{r.nama}</td>
                <td>{r.value !== null ? formatAreaKm2(r.value) : ''}</td>
              </tr>
            ))}
        </tbody>
      </table>
      <a href="#tabel-kecamatan" className="mt-2 inline-flex text-caption text-ink-2 underline underline-offset-4 hover:text-ink-1">
        Lihat tabel lengkap
      </a>
    </div>
  );
}
