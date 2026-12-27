import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { Dropzone } from '../Dropzone';

const pdf = new File(['%PDF-'], 'cv.pdf', { type: 'application/pdf' });

describe('Dropzone', () => {
  it('passes on a file chosen with the picker', () => {
    const onFile = vi.fn();
    render(<Dropzone onFile={onFile} />);

    fireEvent.change(screen.getByLabelText('Choose a PDF'), { target: { files: [pdf] } });

    expect(onFile).toHaveBeenCalledWith(pdf);
  });

  it('passes on a dropped file and highlights while dragging', () => {
    const onFile = vi.fn();
    render(<Dropzone onFile={onFile} />);
    const zone = screen.getByTestId('dropzone');

    fireEvent.dragEnter(zone, { dataTransfer: { files: [] } });
    expect(zone).toHaveClass('dropzone--active');

    const drop = createEvent.drop(zone);
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [pdf] } });
    fireEvent(zone, drop);

    expect(onFile).toHaveBeenCalledWith(pdf);
    expect(zone).not.toHaveClass('dropzone--active');
  });

  it('ignores files while disabled', () => {
    const onFile = vi.fn();
    render(<Dropzone onFile={onFile} disabled />);
    const zone = screen.getByTestId('dropzone');

    const drop = createEvent.drop(zone);
    Object.defineProperty(drop, 'dataTransfer', { value: { files: [pdf] } });
    fireEvent(zone, drop);

    expect(onFile).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Choose a PDF')).toBeDisabled();
  });
});
