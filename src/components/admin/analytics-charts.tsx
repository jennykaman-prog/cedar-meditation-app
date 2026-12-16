'use client';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

interface Day { day: string; views: number; unique_viewers: number; reading_minutes: number; listening_minutes: number; active_visitors: number }
interface Cat { name: string; views: number; unique_viewers: number }

const axis = { fontSize: 11, fill: 'var(--muted-foreground)' };
const grid = { stroke: 'var(--border)', strokeDasharray: '3 3' };
const tip = { contentStyle: { background: 'var(--popover)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 } };

/** Colours come from the theme's chart tokens (light/dark aware). Every chart also has a data table equivalent below. */
export function AnalyticsCharts({ days, cats }: { days: Day[]; cats: Cat[] }) {
  const short = (d: string) => d.slice(5);
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <figure className="rounded-xl border bg-card p-4" aria-label="Views and unique viewers per day">
        <figcaption className="mb-2 text-sm font-medium">Views &amp; unique viewers per day</figcaption>
        <ResponsiveContainer width="100%" height={240}>
          <LineChart data={days}><CartesianGrid {...grid} /><XAxis dataKey="day" tickFormatter={short} tick={axis} minTickGap={20} /><YAxis allowDecimals={false} tick={axis} width={32} /><Tooltip {...tip} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <Line type="monotone" dataKey="views" name="Views" stroke="var(--chart-1)" strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="unique_viewers" name="Unique viewers" stroke="var(--chart-3)" strokeWidth={2} dot={false} /></LineChart>
        </ResponsiveContainer>
      </figure>
      <figure className="rounded-xl border bg-card p-4" aria-label="Engaged reading and listening minutes per day">
        <figcaption className="mb-2 text-sm font-medium">Engaged reading vs. listening (minutes/day)</figcaption>
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart data={days}><CartesianGrid {...grid} /><XAxis dataKey="day" tickFormatter={short} tick={axis} minTickGap={20} /><YAxis tick={axis} width={32} /><Tooltip {...tip} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <Area type="monotone" dataKey="reading_minutes" name="Reading" stackId="1" stroke="var(--chart-1)" fill="var(--chart-1)" fillOpacity={0.35} />
            <Area type="monotone" dataKey="listening_minutes" name="Listening" stackId="1" stroke="var(--chart-2)" fill="var(--chart-2)" fillOpacity={0.35} /></AreaChart>
        </ResponsiveContainer>
      </figure>
      <figure className="rounded-xl border bg-card p-4 lg:col-span-2" aria-label="Views by category">
        <figcaption className="mb-2 text-sm font-medium">Views by category</figcaption>
        <ResponsiveContainer width="100%" height={Math.max(160, cats.length * 44)}>
          <BarChart data={cats} layout="vertical" margin={{ left: 16 }}><CartesianGrid {...grid} horizontal={false} /><XAxis type="number" allowDecimals={false} tick={axis} /><YAxis type="category" dataKey="name" tick={axis} width={110} /><Tooltip {...tip} /><Legend wrapperStyle={{ fontSize: 12 }} />
            <Bar dataKey="views" name="Views" fill="var(--chart-1)" radius={[0, 4, 4, 0]} /><Bar dataKey="unique_viewers" name="Unique viewers" fill="var(--chart-3)" radius={[0, 4, 4, 0]} /></BarChart>
        </ResponsiveContainer>
      </figure>
    </div>
  );
}
