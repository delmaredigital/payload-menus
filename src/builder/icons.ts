export const icons = {
  page: 'M4 2h5l3 3v9H4zM9 2v3h3', folder: 'M2 4h4l1.5 2H14v7H2z', link: 'M7 9a3 3 0 0 0 4 0l2-2a3 3 0 0 0-4-4M9 7a3 3 0 0 0-4 0L3 9a3 3 0 0 0 4 4', heading: 'M3 4h10M3 8h6', languages: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2M2 8h12M8 2c2.2 2 2.2 10 0 12M8 2c-2.2 2-2.2 10 0 12',
  settings: 'M2 5h6M12 5h2M2 11h2M8 11h6M10 3v4M6 9v4', arrow: 'M4 6l4 4 4-4', search: 'M7 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9M10.5 10.5L14 14',
  up: 'M8 13V3M4 7l4-4 4 4', down: 'M8 3v10M4 9l4 4 4-4', in: 'M2 3v10M5 8h9M10 4l4 4-4 4', out: 'M14 3v10M11 8H2M6 4L2 8l4 4', copy: 'M5 5h9v9H5zM2 11V2h9', bin: 'M3 4h10M6 4V2h4v2M4 4l1 10h6l1-10',
  plus: 'M8 3v10M3 8h10', close: 'M4 4l8 8M12 4l-8 8', grip: 'M6 3h.01M10 3h.01M6 8h.01M10 8h.01M6 13h.01M10 13h.01', more: 'M3 8h.01M8 8h.01M13 8h.01',
  undo: 'M6 3 3 6l3 3M3 6h6a4 4 0 0 1 0 8H6', redo: 'M10 3l3 3-3 3M13 6H7a4 4 0 0 0 0 8h3', expand: 'M6 2H2v4M10 2h4v4M6 14H2v-4M10 14h4v-4', shrink: 'M2 6h4V2M14 6h-4V2M2 10h4v4M14 10h-4v4',
} as const
export type IconName = keyof typeof icons
