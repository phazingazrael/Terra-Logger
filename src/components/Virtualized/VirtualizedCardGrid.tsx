import { Box } from "@mui/material";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  Fragment,
  memo,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";

type VirtualizedCardGridProps<T> = {
  items: readonly T[];
  getKey: (item: T, index: number) => string;
  renderItem: (item: T, index: number) => ReactNode;
  estimateRowHeight?: number;
  gap?: number;
  rowGap?: number;
  minColumnWidth?: number;
  overscan?: number;
  fixedRowHeight?: boolean;
  className?: string;
};

function getColumnCount(width: number, minColumnWidth: number, gap: number) {
  return Math.max(1, Math.floor((width + gap) / (minColumnWidth + gap)));
}

function CardRowContent<T>({
  items,
  start,
  count,
  getKey,
  renderItem,
}: {
  items: readonly T[];
  start: number;
  count: number;
  getKey: VirtualizedCardGridProps<T>["getKey"];
  renderItem: VirtualizedCardGridProps<T>["renderItem"];
}): ReactNode {
  return items
    .slice(start, start + count)
    .map((item, offset) => (
      <Fragment key={getKey(item, start + offset)}>
        {renderItem(item, start + offset)}
      </Fragment>
    ));
}

const CardRow = memo(CardRowContent) as typeof CardRowContent;

export function VirtualizedCardGrid<T>({
  items,
  getKey,
  renderItem,
  estimateRowHeight = 360,
  gap = 16,
  rowGap = gap,
  minColumnWidth = 240,
  overscan = 3,
  fixedRowHeight = false,
  className,
}: Readonly<VirtualizedCardGridProps<T>>) {
  const gridRef = useRef<HTMLDivElement | null>(null);
  const [scrollElement, setScrollElement] = useState<HTMLElement | null>(null);
  const [width, setWidth] = useState(0);
  const [scrollMargin, setScrollMargin] = useState(0);

  useLayoutEffect(() => {
    const grid = gridRef.current;
    setScrollElement((grid?.closest(".Content") as HTMLElement | null) ?? null);
  }, []);

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;

    const updateMeasurements = () => {
      setWidth(grid.clientWidth);
      if (scrollElement) {
        const gridRect = grid.getBoundingClientRect();
        const scrollRect = scrollElement.getBoundingClientRect();
        setScrollMargin(
          gridRect.top - scrollRect.top + scrollElement.scrollTop,
        );
      }
    };

    updateMeasurements();
    const observer = new ResizeObserver(updateMeasurements);
    observer.observe(grid);
    if (scrollElement) observer.observe(scrollElement);
    window.addEventListener("resize", updateMeasurements);

    return () => {
      observer.disconnect();
      window.removeEventListener("resize", updateMeasurements);
    };
  }, [scrollElement]);

  const columnCount = getColumnCount(width, minColumnWidth, gap);
  const rowCount = Math.ceil(items.length / columnCount);
  const rowKeys = useMemo(
    () =>
      Array.from({ length: rowCount }, (_, rowIndex) => {
        const index = rowIndex * columnCount;
        return `row-${getKey(items[index], index)}`;
      }),
    [items, columnCount, rowCount, getKey],
  );
  // TanStack invalidates its measurement cache when this callback changes.
  const getRowKey = useCallback((index: number) => rowKeys[index], [rowKeys]);

  const virtualizer = useVirtualizer({
    count: rowCount,
    getScrollElement: () => scrollElement,
    estimateSize: () => estimateRowHeight,
    overscan,
    scrollMargin,
    getItemKey: getRowKey,
  });

  useEffect(() => {
    if (!fixedRowHeight) virtualizer.measure();
  }, [fixedRowHeight, virtualizer]);

  return (
    <Box
      ref={gridRef}
      className={className}
      sx={{
        position: "relative",
        height: virtualizer.getTotalSize(),
        width: "100%",
      }}
    >
      {virtualizer.getVirtualItems().map((virtualRow) => {
        const startIndex = virtualRow.index * columnCount;

        return (
          <Box
            key={virtualRow.key}
            ref={fixedRowHeight ? undefined : virtualizer.measureElement}
            data-index={virtualRow.index}
            sx={{
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              boxSizing: "border-box",
              transform: `translate3d(0, ${virtualRow.start - scrollMargin}px, 0)`,
              display: "grid",
              gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))`,
              columnGap: `${gap}px`,
              rowGap: `${rowGap}px`,
              paddingBottom: `${rowGap}px`,
              ...(fixedRowHeight
                ? { height: `${estimateRowHeight}px`, contain: "layout paint" }
                : {}),
            }}
          >
            <CardRow
              items={items}
              start={startIndex}
              count={columnCount}
              getKey={getKey}
              renderItem={renderItem}
            />
          </Box>
        );
      })}
    </Box>
  );
}
