import { createTheme, type PaletteMode } from '@mui/material/styles';

export const createToolsTheme = (mode: PaletteMode) => {
  const dark = mode === 'dark';
  return createTheme({
    palette: {
      mode,
      primary: { main: dark ? '#d2d9e2' : '#374755', contrastText: dark ? '#17191d' : '#fff' },
      background: { default: dark ? '#111214' : '#f4f6f8', paper: dark ? '#191b1e' : '#fff' },
      text: { primary: dark ? '#edf0f3' : '#17191d', secondary: dark ? '#9ba3ad' : '#525e6a' },
      divider: dark ? '#30343a' : '#d7dce3',
    },
    typography: {
      fontFamily: "'Segoe UI', system-ui, sans-serif",
      h4: { fontWeight: 700, letterSpacing: '-0.025em' },
      button: { textTransform: 'none', fontWeight: 600 },
    },
    shape: { borderRadius: 8 },
    components: {
      MuiButton: { defaultProps: { disableElevation: true, size: 'small' } },
      MuiTextField: { defaultProps: { size: 'small', fullWidth: true } },
    },
  });
};
