import { useState, type ReactNode } from 'react'

// Fixed-height rows bound layout work for both the dictionary and script diagnostics.
export function Results<T>({ rows, render }: { rows: T[]; render: (row: T, i: number) => ReactNode }) {
  const [top, scroll] = useState(0)
  const h = 36,
    first = Math.max(0, Math.min(rows.length - 5, Math.floor(top / h)) - 3)
  return (
    <div className="k-results" onScroll={(e) => scroll(e.currentTarget.scrollTop)}>
      <div style={{ height: rows.length * h, position: 'relative' }}>
        {rows.slice(first, first + 12).map((row, j) => (
          <div key={first + j} className="k-row" style={{ top: (first + j) * h, height: h }}>
            {render(row, first + j)}
          </div>
        ))}
      </div>
    </div>
  )
}
