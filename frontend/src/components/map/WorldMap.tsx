"use client";

import { useMemo } from "react";
import { PuzzleMap } from "./PuzzleMap";
import { toPieces, type MapCountry } from "./world";

export function WorldMap({ countries }: { countries: MapCountry[] }) {
  const pieces = useMemo(() => toPieces(countries), [countries]);
  return <PuzzleMap pieces={pieces} />;
}
