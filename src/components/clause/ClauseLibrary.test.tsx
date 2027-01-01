// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';

vi.mock('../../services/firebaseService', () => ({ sortByOrderAndName: (items: unknown[]) => items }));

import { ClauseLibrary } from './ClauseLibrary';

const onSelectFolder = vi.fn();
const renderLibrary = (extra = {}) => render(
  <ClauseLibrary
    clauses={[{ id: 'c1', name: 'Предмет', titleRu: 'Предмет', contentRu: 'Текст', contentEn: '', folderId: 'f1' } as any]}
    folders={[{ id: 'f1', name: 'Поставка', parentId: '', order: 1 }]}
    selectedCategory="all" onSelectCategory={() => {}}
    selectedFolderId="f1" onSelectFolder={onSelectFolder}
    expandedFolderIds={[]} onToggleExpandFolder={() => {}}
    searchQuery="" onSearchChange={() => {}}
    onlyFavorites={false} onToggleOnlyFavorites={() => {}}
    onEditClause={() => {}} onDeleteClause={() => {}}
    {...extra}
  />
);

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); vi.restoreAllMocks(); onSelectFolder.mockClear(); });

describe('ClauseLibrary: folders on the full page', () => {
  it('hides the folders, keeps the chosen folder visible and remembers the choice', () => {
    renderLibrary({ wide: true });
    expect(screen.getByText('Папки рубрикатора')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Згорнути панель папок'));
    expect(screen.queryByText('Папки рубрикатора')).toBeNull();
    fireEvent.click(screen.getByLabelText('Показати пункти з усіх папок'));
    expect(onSelectFolder).toHaveBeenCalledWith(null);

    cleanup();
    renderLibrary({ wide: true });
    expect(screen.queryByText('Папки рубрикатора')).toBeNull();
    fireEvent.click(screen.getByTitle('Розгорнути папки'));
    expect(screen.getByText('Папки рубрикатора')).toBeTruthy();
  });

  it('remembers the narrow panel of the editor separately', () => {
    renderLibrary({ wide: true });
    fireEvent.click(screen.getByLabelText('Згорнути панель папок'));
    cleanup();
    renderLibrary();
    expect(screen.getByTitle('Згорнути папки').getAttribute('aria-expanded')).toBe('true');
  });

  it('works when the browser storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    renderLibrary({ wide: true });
    fireEvent.click(screen.getByLabelText('Згорнути панель папок'));
    expect(screen.getByTitle('Розгорнути папки')).toBeTruthy();
  });
});
