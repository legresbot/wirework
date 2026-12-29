/**
 * The grid knows what stays at the window's top above it, and where its sheets lie, for as long as it is edited: looked
 * for anew when the page is another one — inside a widget there is a line that leads out of it — and when one of
 * them, the grid or the window gets another size.
 */
import { useLayoutEffect } from "react";
import { findCovers, forgetCovers, type Places } from "./measure";

export function useCovered(places: Places, subject: string): void {
  useLayoutEffect(() => {
    const look = () => void findCovers(places);
    const watched = new ResizeObserver(look);
    for (const element of [places.root, ...findCovers(places)]) watched.observe(element);
    window.addEventListener("resize", look);
    return () => {
      window.removeEventListener("resize", look);
      watched.disconnect();
      forgetCovers(places);
    };
  }, [places, subject]);
}
