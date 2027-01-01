// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import React, { useRef, useState } from 'react';
import { render, fireEvent, cleanup, renderHook, act } from '@testing-library/react';
import { highlightMatches } from './highlightMatches';
import { emitVariableHover, onVariableHover, variableHoverKey } from './variableHover';
import { downloadBlob, downloadUrl } from './download';
import { escapeXml } from './xml';
import { formatDateTimeRu } from './dates';
import { useClickOutside } from '../hooks/ui/useClickOutside';
import { useFileDrop } from '../hooks/ui/useFileDrop';
import { InsertPositionMenu } from '../components/common/InsertPositionMenu';

afterEach(() => cleanup());

describe('highlightMatches', () => {
  it('wraps every match and keeps the rest of the text', () => {
    const { container } = render(<p>{highlightMatches('Поставщик и поставка', /пост/gi)}</p>);
    expect(container.innerHTML).toBe('<p><span class="cb-hit">Пост</span>авщик и <span class="cb-hit">пост</span>авка</p>');
  });
  it('returns the text itself when there is nothing to highlight', () => {
    expect(highlightMatches('текст', /нет/g)).toBe('текст');
    expect(highlightMatches('текст', null)).toBe('текст');
  });
});

describe('variableHover', () => {
  it('normalises keys and delivers hover events to subscribers', () => {
    expect(variableHoverKey(' [Цена] ')).toBe('цена');
    const seen: string[] = [];
    const off = onVariableHover((key, hovered) => seen.push(`${key}:${hovered}`));
    emitVariableHover('[Цена]', true);
    off();
    emitVariableHover('[Цена]', false);
    expect(seen).toEqual(['цена:true']);
  });
});

describe('download', () => {
  it('clicks a temporary link with the file name and releases the object URL', () => {
    const create = vi.fn(() => 'blob:x');
    const revoke = vi.fn();
    Object.assign(URL, { createObjectURL: create, revokeObjectURL: revoke });
    const clicks: string[] = [];
    const spy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicks.push(`${this.getAttribute('href')}|${this.download}`);
    });
    downloadBlob(new Blob(['x']), 'a.xml');
    downloadUrl('data:text/json,{}', 'b.json');
    expect(clicks).toEqual(['blob:x|a.xml', 'data:text/json,{}|b.json']);
    expect(revoke).toHaveBeenCalledWith('blob:x');
    expect(document.querySelectorAll('a').length).toBe(0);
    spy.mockRestore();
  });
});

describe('escapeXml and formatDateTimeRu', () => {
  it('escapes the five XML characters', () => {
    expect(escapeXml(`<a href="x">Tom & 'Jerry'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;Tom &amp; &apos;Jerry&apos;&lt;/a&gt;');
  });
  it('formats with or without seconds', () => {
    const ms = new Date(2026, 11, 1, 10, 5, 7).getTime();
    expect(formatDateTimeRu(ms)).toBe('01.12.2026, 10:05');
    expect(formatDateTimeRu(ms, { seconds: true })).toBe('01.12.2026, 10:05:07');
    expect(formatDateTimeRu(null)).toBe('—');
  });
});

describe('useClickOutside', () => {
  const Menu: React.FC<{ onOutside: () => void; active?: boolean }> = ({ onOutside, active = true }) => {
    const ref = useRef<HTMLDivElement>(null);
    useClickOutside(ref, onOutside, active);
    return <div><div ref={ref} data-testid="in">menu</div><span data-testid="out">page</span></div>;
  };
  it('fires only for clicks outside, and only while active', () => {
    const onOutside = vi.fn();
    const { getByTestId, rerender } = render(<Menu onOutside={onOutside} />);
    fireEvent.mouseDown(getByTestId('in'));
    expect(onOutside).not.toHaveBeenCalled();
    fireEvent.mouseDown(getByTestId('out'));
    expect(onOutside).toHaveBeenCalledTimes(1);
    rerender(<Menu onOutside={onOutside} active={false} />);
    fireEvent.mouseDown(getByTestId('out'));
    expect(onOutside).toHaveBeenCalledTimes(1);
  });
});

describe('useFileDrop', () => {
  it('tracks dragging and passes picked or dropped files on', () => {
    const onFile = vi.fn();
    const { result } = renderHook(() => useFileDrop(onFile));
    const file = new File(['x'], 'a.docx');
    act(() => result.current.handleDragOver({ preventDefault() {} } as any));
    expect(result.current.isDragging).toBe(true);
    act(() => result.current.handleDrop({ preventDefault() {}, dataTransfer: { files: [file] } } as any));
    expect(result.current.isDragging).toBe(false);
    act(() => result.current.handleFileChange({ target: { files: [file] } } as any));
    expect(onFile).toHaveBeenCalledTimes(2);
  });
});

describe('InsertPositionMenu', () => {
  it('offers above/below the selected clause and start/end of the contract', () => {
    const onChoose = vi.fn();
    const { getByText } = render(
      <InsertPositionMenu open variant="card" motionKey="m" selectedClauseId="c2" selectedClauseNumber={2} onChoose={onChoose} />
    );
    fireEvent.click(getByText('Вище пункту № 2'));
    fireEvent.click(getByText('Нижче пункту № 2'));
    fireEvent.click(getByText('На початок договору'));
    fireEvent.click(getByText('У кінець договору'));
    expect(onChoose.mock.calls).toEqual([['above', 'c2'], ['below', 'c2'], ['start', undefined], ['end', undefined]]);
  });
  it('asks to choose a position when no clause is selected', () => {
    const { getByText, queryByText } = render(<InsertPositionMenu open variant="toolbar" motionKey="m" onChoose={() => {}} />);
    expect(getByText('Виберіть місце в договорі')).toBeTruthy();
    expect(queryByText(/Вище пункту/)).toBeNull();
  });
});
