import { useState, type ReactNode } from 'react';
import { AppBar, Box, Button, Divider, Drawer, IconButton, Link, List, ListItemButton, ListItemText, Toolbar, Tooltip, Typography } from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import CloseIcon from '@mui/icons-material/Close';
import DarkModeOutlined from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlined from '@mui/icons-material/LightModeOutlined';
import { tools } from './toolDirectory';

interface NavigationProps {
  activeId?: string;
  dark: boolean;
  onSwitchTheme: () => void;
  profile?: ReactNode;
}

const ToolsNavigation = ({ activeId, dark, onSwitchTheme, profile }: NavigationProps) => {
  const [open, setOpen] = useState(false);
  const themeLabel = dark ? 'Light mode' : 'Dark mode';
  const href = (id: string) => (id === activeId ? '#' : '/#') + id;
  return <AppBar position="static" color="default" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider' }}>
    <Toolbar variant="dense" sx={{ gap: 1 }}>
      <IconButton aria-label="Open tools menu" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}
        sx={{ display: { xs: 'inline-flex', md: 'none' } }}><MenuIcon /></IconButton>
      <Link href="/" color="inherit" underline="none" sx={{ fontWeight: 700 }} noWrap>DevZhuk Tools</Link>
      <Box component="nav" aria-label="Developer tools" sx={{ display: { xs: 'none', md: 'flex' }, gap: .5, ml: 1 }}>
        {tools.map(tool => <Button key={tool.id} href={href(tool.id)} aria-current={tool.id === activeId ? 'page' : undefined}
          variant={tool.id === activeId ? 'outlined' : 'text'}>{tool.label}</Button>)}
      </Box>
      <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center', gap: .5 }}>
        <Tooltip title={themeLabel}><IconButton onClick={onSwitchTheme} aria-label={themeLabel}>
          {dark ? <LightModeOutlined /> : <DarkModeOutlined />}
        </IconButton></Tooltip>
        {profile}
      </Box>
    </Toolbar>
    <Drawer open={open} onClose={() => setOpen(false)} slotProps={{ paper: { 'aria-labelledby': 'tools-menu-title', sx: { width: 280, maxWidth: '90vw' } } }}>
      <Toolbar variant="dense"><Typography id="tools-menu-title" variant="h6" sx={{ flex: 1 }}>Tools</Typography>
        <IconButton aria-label="Close tools menu" onClick={() => setOpen(false)}><CloseIcon /></IconButton>
      </Toolbar>
      <Divider />
      <List component="nav" aria-label="Developer tools">
        <ListItemButton component="a" href="/" selected={!activeId} onClick={() => setOpen(false)}>All tools</ListItemButton>
        {tools.map(tool => <ListItemButton component="a" key={tool.id} href={href(tool.id)}
          selected={tool.id === activeId} aria-current={tool.id === activeId ? 'page' : undefined} onClick={() => setOpen(false)}>
          <ListItemText primary={tool.title} />
        </ListItemButton>)}
      </List>
    </Drawer>
  </AppBar>;
};

export default ToolsNavigation;
