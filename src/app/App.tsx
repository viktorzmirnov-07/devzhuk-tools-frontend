import { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from 'react';
import { Box, Card, CardActionArea, CardContent, Container, CssBaseline, LinearProgress, ThemeProvider, Typography } from '@mui/material';
import ChevronRight from '@mui/icons-material/ChevronRight';
import ToolsNavigation from './ToolsNavigation';
import { tools } from './toolDirectory';
import { createToolsTheme } from './theme';
import { modeChanged, preferenceKeys, preferencesRestored, readPreferences } from './preferencesSlice';
import { useToolsDispatch, useToolsSelector } from './store';

const PlanningPoker = lazy(() => import('../features/planning-poker/components/PlanningPoker'));
const PokerPreview = lazy(() => import('../features/planning-poker/preview/PokerPreview'));
const App = () => {
  const [hash, setHash] = useState(location.hash);
  const dispatch = useToolsDispatch();
  const mode = useToolsSelector(state => state.preferences.mode);
  const theme = useMemo(() => createToolsTheme(mode), [mode]);
  const preview = hash === '#poker-preview';
  const active = tools.find(tool => preview ? tool.id === 'poker' : '#' + tool.id === hash);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = mode;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.palette.background.default);
  }, [mode, theme]);

  useEffect(() => {
    const navigate = () => setHash(location.hash);
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);

  useEffect(() => {
    document.title = (preview ? 'Poker lounge preview · ' : active ? active.title + ' · ' : '') + 'DevZhuk Tools';
  }, [active, preview]);

  useEffect(() => {
    const syncPreferences = (event: StorageEvent) => {
      if (event.key === null || event.key === preferenceKeys.mode || event.key === preferenceKeys.playerName)
        dispatch(preferencesRestored(readPreferences()));
    };
    window.addEventListener('storage', syncPreferences);
    return () => window.removeEventListener('storage', syncPreferences);
  }, [dispatch]);

  const switchTheme = () => dispatch(modeChanged(mode === 'dark' ? 'light' : 'dark'));

  const toolbar = (profile?: ReactNode) =>
    <ToolsNavigation activeId={active?.id} dark={mode === 'dark'} onSwitchTheme={switchTheme} profile={profile} />;

  return <ThemeProvider theme={theme}>
    <CssBaseline />
    <Suspense fallback={<LinearProgress aria-label="Opening tool" />}>
      {preview ? <PokerPreview />
      : active?.id === 'poker' ? <PlanningPoker renderToolbar={toolbar} /> : <>
        {toolbar()}
        {active?.Page ? <active.Page /> : <Container component="main" maxWidth="md" sx={{ py: 3 }}>
          <Typography component="h1" variant="h4" gutterBottom>Tools</Typography>
          <Box component="ul" sx={{ p: 0, m: 0, listStyle: 'none', display: 'grid', gap: 1.5, gridTemplateColumns: { sm: 'repeat(2,minmax(0,1fr))' } }}>
            {tools.map(tool => <Card key={tool.id} component="li" variant="outlined">
              <CardActionArea component="a" href={'#' + tool.id} sx={{ height: '100%' }}>
                <CardContent sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                  <Box><Typography component="h2" variant="subtitle1" sx={{ fontWeight: 650 }}>{tool.title}</Typography>
                    <Typography variant="body2" color="text.secondary">{tool.description}</Typography></Box>
                  <ChevronRight color="action" />
                </CardContent>
              </CardActionArea>
            </Card>)}
          </Box>
        </Container>}
      </>}
    </Suspense>
  </ThemeProvider>;
};

export default App;
