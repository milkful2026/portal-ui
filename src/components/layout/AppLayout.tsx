import { useState } from 'react';
import { Outlet, Link as RouterLink, useNavigate, useLocation } from 'react-router-dom';
import AppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import Typography from '@mui/material/Typography';
import Drawer from '@mui/material/Drawer';
import List from '@mui/material/List';
import ListItemButton from '@mui/material/ListItemButton';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListItemText from '@mui/material/ListItemText';
import IconButton from '@mui/material/IconButton';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import MenuIcon from '@mui/icons-material/Menu';
import DashboardIcon from '@mui/icons-material/Dashboard';
import GroupIcon from '@mui/icons-material/Group';
import PeopleAltIcon from '@mui/icons-material/PeopleAlt';
import Inventory2Icon from '@mui/icons-material/Inventory2';
import CategoryIcon from '@mui/icons-material/Category';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import AccountBalanceWalletIcon from '@mui/icons-material/AccountBalanceWallet';
import AdminPanelSettingsIcon from '@mui/icons-material/AdminPanelSettings';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useAuth } from '../../auth/AuthContext';

const DRAWER_WIDTH = 240;

export default function AppLayout() {
  const { user, logout, hasPage } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isMobile = useMediaQuery('(max-width:599px)');
  const [mobileOpen, setMobileOpen] = useState(false);

  // An entry shows only if the admin's roles grant its page (UX only — the
  // route guard in App.tsx and every API enforce the same page access).
  // "Users" (admin staff) and "Customers" stay distinct entries:
  // the two are easy to conflate and must not be merged.
  const navItems = [
    { label: 'Dashboard', to: '/', icon: <DashboardIcon />, page: null },
    { label: 'Users', to: '/admin-users', icon: <GroupIcon />, page: 'users' as const },
    { label: 'Roles & Access', to: '/roles', icon: <AdminPanelSettingsIcon />, page: 'roles' as const },
    { label: 'Customers', to: '/customer-accounts', icon: <PeopleAltIcon />, page: 'customer_accounts' as const },
    { label: 'Inventory', to: '/inventory', icon: <Inventory2Icon />, page: 'inventory' as const },
    { label: 'Catalog', to: '/catalog', icon: <CategoryIcon />, page: 'catalog' as const },
    { label: 'Orders', to: '/orders', icon: <ReceiptLongIcon />, page: 'orders' as const },
    { label: 'Transactions', to: '/transactions', icon: <AccountBalanceWalletIcon />, page: 'transactions' as const },
  ].filter((item) => item.page === null || hasPage(item.page));

  function handleLogout() {
    // logout(), not clearSession(): the next person to sign in must not be
    // sent back to this page, which their roles may not allow.
    logout();
    navigate('/login', { replace: true });
  }

  const drawerContent = (
    <List>
      {navItems.map((item) => (
        <ListItemButton
          key={item.to}
          component={RouterLink}
          to={item.to}
          selected={location.pathname === item.to}
          onClick={() => setMobileOpen(false)}
        >
          <ListItemIcon>{item.icon}</ListItemIcon>
          <ListItemText primary={item.label} />
        </ListItemButton>
      ))}
    </List>
  );

  return (
    <Box sx={{ display: 'flex' }}>
      <AppBar position="fixed" sx={{ zIndex: (theme) => theme.zIndex.drawer + 1 }}>
        <Toolbar>
          {isMobile && (
            <IconButton
              color="inherit"
              edge="start"
              aria-label="Open navigation"
              onClick={() => setMobileOpen(true)}
              sx={{ mr: 2 }}
            >
              <MenuIcon />
            </IconButton>
          )}
          <Typography variant="h6" component="div" sx={{ flexGrow: 1 }}>
            Freshoza Admin Console
          </Typography>
          {user && (
            // Welcome line stacked above the Log out button, right-aligned.
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
              <Typography variant="body2" component="div" noWrap sx={{ lineHeight: 1.2 }}>
                Welcome, {user.name || user.email}
              </Typography>
              <Button color="inherit" size="small" onClick={handleLogout} sx={{ py: 0, minWidth: 0 }}>
                Log out
              </Button>
            </Box>
          )}
        </Toolbar>
      </AppBar>

      {isMobile ? (
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={() => setMobileOpen(false)}
          ModalProps={{ keepMounted: true }}
          sx={{ '& .MuiDrawer-paper': { width: DRAWER_WIDTH } }}
        >
          <Toolbar />
          {drawerContent}
        </Drawer>
      ) : (
        <Drawer
          variant="permanent"
          sx={{
            width: DRAWER_WIDTH,
            flexShrink: 0,
            '& .MuiDrawer-paper': { width: DRAWER_WIDTH, boxSizing: 'border-box' },
          }}
        >
          <Toolbar />
          {drawerContent}
        </Drawer>
      )}

      {/* minWidth: 0 lets the main area shrink below its content's width (a flex
          item's default is min-width: auto), so wide tables scroll inside their
          own container instead of pushing the whole page past the window. */}
      <Box
        component="main"
        sx={{ flexGrow: 1, minWidth: 0, p: 3, width: { sm: `calc(100% - ${DRAWER_WIDTH}px)` } }}
      >
        <Toolbar />
        <Outlet />
      </Box>
    </Box>
  );
}
