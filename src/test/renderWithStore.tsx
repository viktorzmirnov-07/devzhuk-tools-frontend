import { render } from '@testing-library/react';
import { Provider } from 'react-redux';
import type { ReactElement } from 'react';
import { createToolsStore } from '../app/store';

export const renderWithStore = (element: ReactElement) => {
  const store = createToolsStore();
  return render(element, { wrapper: ({ children }) => <Provider store={store}>{children}</Provider> });
};
