"use client";

/** Round-count and winner-HP histograms for a run. */

import { useMemo } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import type { RawResult } from "@/domain/combat-lab/simulation/RawResult";
import { roundsDistribution, winnerHpDistribution, type CountBucket } from "@/domain/combat-lab/analysis/distributions";
import { Card, CardContent, CardHeader, CardTitle } from "@/common/components/ui/card";
import { ChartValues } from './ChartValues';

export function StatisticsDashboard({ results }: { results: RawResult[] })
{
  const rounds = useMemo(() => roundsDistribution(results), [results]);
  const winnerHp = useMemo(() => winnerHpDistribution(results), [results]);

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <BarPanel title="Długość walk (rundy)" data={rounds} color="#3b82f6" />
      <BarPanel title="HP zwycięzcy" data={winnerHp} color="#10b981" />
    </div>
  );
}

function BarPanel({ title, data, color }: { title: string; data: CountBucket[]; color: string })
{
  return (
    <Card>
      <CardHeader><CardTitle className="text-sm">{title}</CardTitle></CardHeader>
      <CardContent>
        {data.length === 0 ? (
          <p className="text-sm text-muted-foreground">Brak danych.</p>
        ) : (
          <ResponsiveContainer width="100%" height={220}>
            <BarChart data={data} margin={{ top: 8, right: 8, bottom: 8, left: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(0 0% 50% / 0.2)" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} interval={0} angle={data.length > 8 ? -30 : 0} textAnchor={data.length > 8 ? "end" : "middle"} height={data.length > 8 ? 60 : 30} />
              <YAxis tick={{ fontSize: 11 }} allowDecimals={false} width={36} />
              <Tooltip cursor={{ fill: "hsl(0 0% 50% / 0.1)" }} />
              <Bar dataKey="count" fill={color} radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
        {data.length > 0 && <ChartValues data={data} />}
      </CardContent>
    </Card>
  );
}
