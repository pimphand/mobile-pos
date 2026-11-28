import { useWindowDimensions } from 'react-native';

export type Breakpoint = 'compact' | 'medium' | 'expanded';

/**
 * Ambang mengikuti docs/REACT_NATIVE_ANDROID.md §9:
 * compact < 600 dp, medium 600–839 dp, expanded >= 840 dp.
 */
export function useBreakpoint() {
  const { width, height } = useWindowDimensions();
  const layout: Breakpoint = width >= 840 ? 'expanded' : width >= 600 ? 'medium' : 'compact';

  return {
    width,
    height,
    layout,
    useSideLayout: width >= 600 && width > height,
    isCompact: layout === 'compact',
    isMedium: layout === 'medium',
    isExpanded: layout === 'expanded',
  };
}
