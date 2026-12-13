type Point = [x: number, y: number, radius?: number]

function ring(count: number, radius: number): Point[] {
  return Array.from({ length: count }, (_, i) => {
    const angle = (2 * Math.PI * i) / count
    return [16 + radius * Math.sin(angle), 16 - radius * Math.cos(angle)]
  })
}

function petals(...left: Point[]): Point[] {
  return [...left, ...left.map(([x, y]): Point => [32 - x, y])]
}

// All three silhouettes share 29 dots. Keep nearby angles together during travel.
export const shapes: Record<"focus" | "lotus" | "moon", Point[]> = {
  focus: [...ring(18, 12), ...ring(10, 7), [16, 16, 2.4]],
  lotus: [
    [16, 4],
    [16, 26],
    [16, 16, 1.6],
    ...petals([13.5, 7], [11.7, 10.5], [11, 14], [11.4, 17.5], [12.4, 21], [14, 23.8]),
    ...petals([7.5, 13], [3, 11], [3.6, 14.8], [5, 18.3], [7, 21.3], [9.5, 23.8], [12.5, 25.4]),
  ],
  moon: [
    [14, 4],
    [10.5, 5],
    [7.6, 7.1],
    [5.4, 10],
    [4.2, 13.4],
    [4, 17],
    [5, 20.5],
    [6.9, 23.6],
    [9.7, 26],
    [13.1, 27.5],
    [16.7, 28],
    [20.3, 27.2],
    [23.6, 25.4],
    [26, 22.8],
    [27.5, 19.5],
    [24.5, 18],
    [21, 17.7],
    [17.6, 16.3],
    [15, 14],
    [13.5, 11],
    [13, 7.5],
    [19, 8],
    [23, 4],
    [27, 8],
    [23, 12],
    [23, 8, 1.6],
    [8.4, 15, 0.8],
    [11, 20, 0.8],
    [16.5, 23, 0.8],
  ],
}

const angle = ([x, y]: Point) => Math.atan2(x - 16, 16 - y)
for (const points of Object.values(shapes)) points.sort((a, b) => angle(a) - angle(b))

export function ModeIcon({ name }: { name: keyof typeof shapes }) {
  return (
    <svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true">
      {shapes[name].map(([x, y, radius = 1.14], index) => (
        <circle key={index} r="1" transform={`translate(${x} ${y}) scale(${radius})`} />
      ))}
    </svg>
  )
}
