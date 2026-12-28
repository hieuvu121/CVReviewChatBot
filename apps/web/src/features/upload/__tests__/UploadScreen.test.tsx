import { LIMITS } from '@cv-review/shared';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeXhr } from '../../../test/fake-xhr';
import { SAMPLE_CV } from '../../../test/sample-cv';
import { UploadScreen } from '../UploadScreen';

const pdf = new File(['%PDF-1.4'], 'alex-cv.pdf', { type: 'application/pdf' });

function choose(file: File) {
  // "Choose a PDF" before a file is chosen, "Choose another file" while one uploads.
  fireEvent.change(screen.getByLabelText(/^Choose (a PDF|another file)$/), {
    target: { files: [file] },
  });
}

describe('UploadScreen', () => {
  beforeEach(() => {
    vi.stubGlobal('XMLHttpRequest', FakeXhr);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows the file, the upload progress, then reading, then hands over the CV', async () => {
    const onUploaded = vi.fn();
    render(<UploadScreen onUploaded={onUploaded} />);

    expect(screen.getByRole('list', { name: 'What you get' })).toBeInTheDocument();

    choose(pdf);
    expect(screen.getByText('alex-cv.pdf')).toBeInTheDocument();
    expect(screen.getByText('8 B')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Starting upload…');
    expect(screen.queryByRole('list', { name: 'What you get' })).not.toBeInTheDocument();

    act(() => FakeXhr.last!.progress(45, 100));
    expect(screen.getByRole('status')).toHaveTextContent('Uploading… 45%');
    expect(screen.getByRole('progressbar', { name: 'Upload progress' })).toHaveAttribute(
      'aria-valuenow',
      '45',
    );
    expect(screen.getByText('Upload')).toHaveAttribute('aria-current', 'step');

    act(() => FakeXhr.last!.upload.onload?.());
    expect(screen.getByRole('status')).toHaveTextContent('Reading your CV…');
    expect(screen.getByText('Read')).toHaveAttribute('aria-current', 'step');
    expect(screen.getByText('✓ Upload')).toBeInTheDocument();

    act(() => FakeXhr.last!.respond(200, SAMPLE_CV));
    await waitFor(() => expect(onUploaded).toHaveBeenCalledWith(SAMPLE_CV));
  });

  it('shows the server message for a PDF it cannot use, without Try again', async () => {
    render(<UploadScreen onUploaded={vi.fn()} />);

    choose(pdf);
    act(() =>
      FakeXhr.last!.respond(422, {
        error: { type: 'pdf_no_text', message: 'It may be a scanned image.', retryable: false },
      }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('It may be a scanned image.');
    expect(screen.getByText(/File → Download → PDF/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(screen.getByLabelText('Choose a PDF')).toBeEnabled();
  });

  it('offers Try again after a network failure and uploads the same file', async () => {
    render(<UploadScreen onUploaded={vi.fn()} />);
    choose(pdf);
    const first = FakeXhr.last!;
    act(() => first.failNetwork());

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(FakeXhr.last).not.toBe(first);
    expect((FakeXhr.last!.sentBody as FormData).get('file')).toBe(pdf);
  });

  it('checks the file before uploading', () => {
    render(<UploadScreen onUploaded={vi.fn()} />);
    FakeXhr.last = undefined;
    const big = new File(['x'], 'cv.pdf', { type: 'application/pdf' });
    Object.defineProperty(big, 'size', { value: LIMITS.cvFileMaxBytes + 1 });

    choose(big);

    expect(screen.getByRole('alert')).toHaveTextContent('larger than 4 MB');
    expect(FakeXhr.last).toBeUndefined();
  });

  it('cancels the running upload when another file is picked', async () => {
    const onUploaded = vi.fn();
    render(<UploadScreen onUploaded={onUploaded} />);
    choose(pdf);
    const first = FakeXhr.last!;
    act(() => first.progress(30, 100));

    const other = new File(['%PDF-1.7'], 'second-cv.pdf', { type: 'application/pdf' });
    choose(other);

    expect(first.aborted).toBe(true);
    expect(FakeXhr.last).not.toBe(first);
    expect(screen.getByText('second-cv.pdf')).toBeInTheDocument();
    act(() => FakeXhr.last!.respond(200, SAMPLE_CV));
    await waitFor(() => expect(onUploaded).toHaveBeenCalledTimes(1));
  });

  it('cancels the running upload when the new file is not a PDF', () => {
    render(<UploadScreen onUploaded={vi.fn()} />);
    choose(pdf);
    const first = FakeXhr.last!;

    choose(new File(['x'], 'cv.docx', { type: 'application/msword' }));

    expect(first.aborted).toBe(true);
    expect(screen.getByRole('alert')).toHaveTextContent('not a PDF');
  });

  it('cancels the upload when the screen goes away', () => {
    const { unmount } = render(<UploadScreen onUploaded={vi.fn()} />);
    choose(pdf);

    unmount();

    expect(FakeXhr.last!.aborted).toBe(true);
  });
});
