import React from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, useLocation } from 'react-router-dom';
import { SideNavMenu, SideNavMenuItem } from '@carbon/react';
import { navigate } from '@openmrs/esm-framework';

export interface BillableServicesMenuConfig {
  title: string;
  icon?: React.ComponentType;
  items: Array<{
    name: string;
    title: string;
    path: string;
  }>;
}

function BillableServicesMenuExtension({ config }: { config: BillableServicesMenuConfig }) {
  const { title, icon: Icon, items } = config;
  const { t } = useTranslation();
  const location = useLocation();
  const spaBasePath = `${window.spaBase}/billable-services`;
  const currentPath = location.pathname.replace(spaBasePath, '');

  const handleNavigation = (path: string) => {
    navigate({ to: `${spaBasePath}/${path}` });
  };

  return (
    <SideNavMenu defaultExpanded title={t(title)} renderIcon={Icon}>
      {items.map((item) => (
        <SideNavMenuItem
          key={item.name}
          isActive={currentPath.startsWith(`/${item.path}`)}
          onClick={() => handleNavigation(item.path)}>
          {t(item.title)}
        </SideNavMenuItem>
      ))}
    </SideNavMenu>
  );
}

export const createBillableServicesLeftPanelMenu = (config: BillableServicesMenuConfig) => () => (
  <BrowserRouter>
    <BillableServicesMenuExtension config={config} />
  </BrowserRouter>
);
