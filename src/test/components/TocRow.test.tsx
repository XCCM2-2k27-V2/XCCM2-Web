import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import TocRow from '@/components/Editor/toc/TocRow';

const baseProps = () => ({
  isSelected: false,
  isPulsing: false,
  isFocused: false,
  dropClass: '',
  onContextMenu: vi.fn(),
  dragHandlers: {
    draggable: true,
    onDragStart: vi.fn(),
    onDragOver: vi.fn(),
    onDragLeave: vi.fn(),
    onDrop: vi.fn(),
    onDragEnd: vi.fn(),
  },
  rename: {
    active: false,
    value: '',
    onChange: vi.fn(),
    onSubmit: vi.fn(),
    onKeyDown: vi.fn(),
    onStart: vi.fn(),
  },
});

describe('TocRow : clic et double-clic', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('un simple clic ouvre l’élément après un court délai', () => {
    const props = baseProps();
    const onLabelClick = vi.fn();
    render(<TocRow {...props} type="chapter" label="1. Variables" onLabelClick={onLabelClick} />);

    fireEvent.click(screen.getByText('1. Variables'), { detail: 1 });
    expect(onLabelClick).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(300); });
    expect(onLabelClick).toHaveBeenCalledTimes(1);
  });

  it('un double-clic renomme sans ouvrir l’élément', () => {
    const props = baseProps();
    const onLabelClick = vi.fn();
    render(<TocRow {...props} type="chapter" label="1. Variables" onLabelClick={onLabelClick} />);

    const label = screen.getByText('1. Variables');
    fireEvent.click(label, { detail: 1 });
    fireEvent.click(label, { detail: 2 });
    fireEvent.doubleClick(label);
    act(() => { vi.advanceTimersByTime(300); });

    expect(props.rename.onStart).toHaveBeenCalledTimes(1);
    expect(onLabelClick).not.toHaveBeenCalled();
  });

  it('notion : double-clic sur le titre annule l’ouverture par la ligne', () => {
    const props = baseProps();
    const onRowClick = vi.fn();
    render(<TocRow {...props} type="notion" label="Portée" onRowClick={onRowClick} />);

    const label = screen.getByText('Portée');
    fireEvent.click(label, { detail: 1 });
    fireEvent.doubleClick(label);
    act(() => { vi.advanceTimersByTime(300); });
    expect(onRowClick).not.toHaveBeenCalled();
    expect(props.rename.onStart).toHaveBeenCalledTimes(1);

    fireEvent.click(label, { detail: 1 });
    act(() => { vi.advanceTimersByTime(300); });
    expect(onRowClick).toHaveBeenCalledTimes(1);
  });
});
