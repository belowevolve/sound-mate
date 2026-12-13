import type { SVGProps } from "react"

// Each row is a cut through the same seven-dot grid, including its negative space.
// Compile the lit cells into one SVG path per glyph, once at module load.
function glyph(rows: string) {
  const path = rows
    .split("/")
    .map((row, y) => [...row].map((cell, x) => (cell === "#" ? `M${x} ${y}h.01` : "")).join(""))
    .join("")
  return function DotIcon(props: SVGProps<SVGSVGElement>) {
    return (
      <svg
        viewBox="-1 -1 8 8"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth=".78"
        strokeLinecap="round"
        {...props}
      >
        <path d={path} />
      </svg>
    )
  }
}

export const Sun = glyph("#..#..#/.#...#./..###../#.#.#.#/..###../.#...#./#..#..#")
export const Moon = glyph("..##.../.#.#.../#..#.../#...#../#....##/.#...#./..###..")
export const Clock = glyph("..###../.#.#.#./#..#..#/#..##.#/#.....#/.#...#./..###..")
export const Expand = glyph("###.###/#.....#/#.....#/......./#.....#/#.....#/###.###")
export const Collapse = glyph("..#.#../..#.#../###.###/......./###.###/..#.#../..#.#..")
export const Shuffle = glyph(".....#./##..###/..#.#../...#.../..#.#../##..###/.....#.")
export const Mixer = glyph("..#..../#######/..#..../......./....#../#######/....#..")
export const Play = glyph(".#...../.###.../.#####./.######/.#####./.###.../.#.....")
export const Pause = glyph(".##.##./.##.##./.##.##./.##.##./.##.##./.##.##./.##.##.")
export const Stop = glyph("......./.#####./.#####./.#####./.#####./.#####./.......")
export const Loading = glyph("..###../.#...#./#.....#/#....../#....../.#...../..###..")
export const Close = glyph("#.....#/.#...#./..#.#../...#.../..#.#../.#...#./#.....#")
export const Down = glyph("......./......./#.....#/.#...#./..#.#../...#.../.......")
export const Right = glyph("..#..../...#.../....#../.....#./....#../...#.../..#....")
export const Check = glyph("......./......#/.....#./#...#../.#.#.../..#..../.......")
export const Alert = glyph("..###../.#...#./#..#..#/#..#..#/#.....#/.#.#.#./..###..")
export const Upload = glyph("...#.../..###../.#.#.#./...#.../...#.../#.....#/#######")
export const Reset = glyph("#.###../##...#./###...#/......#/#.....#/.#...#./..###..")
export const Levels = glyph("...#.../.#.#.../.#.#.#./##.#.##/.#.#.#./...#.#./...#...")
export const Output = glyph("...#.../..##.#./####..#/####..#/####..#/..##.#./...#...")
export const Session = glyph(".#####./#.....#/#.###.#/#.....#/#.##..#/#.....#/.#####.")

export const Kick = glyph("..###../.#...#./#.....#/#..#..#/#.....#/.#...#./..###..")
export const Snare = glyph(".#...#./..#.#../#######/#.#.#.#/#..#..#/#.#.#.#/#######")
export const Hats = glyph("...#.../.#####./......./#######/...#.../...#.../..###..")
export const Bass = glyph("....###/....##./...##../.###.../#.#.#../#...#../.###...")
export const Strings = glyph(".....#./....#.#/...#.#./..#.#.#/.#.#.#./#.#.#../.#.#...")
export const Keys = glyph("#######/#.#.#.#/#.#.#.#/#.#.#.#/#.....#/#.....#/#######")
export const Rain = glyph("..##.../.#..##./#.....#/#######/......./.#.#.#./#.#.#..")
export const Wind = glyph("....#../.....#./#####../......./#######/....#../...#...")
export const Shore = glyph("......./.##..#./#..##.#/......./.##..#./#..##.#/.......")
export const Room = glyph("...#.../..#.#../.#...#./#.....#/#.....#/#.....#/#######")
export const Trees = glyph("...#.../..###../.#.#.#./..###../.#####./#.###.#/...#...")
export const Birds = glyph("....#.#/.....#./......./##...##/..#.#../...#.../.......")
export const Handpan = glyph("...#.../..###../.#...#./#..#..#/#######/.#...#./..###..")
export const Bowl = glyph(".....#./....#../...#.../#######/#.....#/.#...#./..###..")
export const Resonance = glyph("..#.#../.#...#./#.....#/#..#..#/#.....#/.#...#./..#.#..")
