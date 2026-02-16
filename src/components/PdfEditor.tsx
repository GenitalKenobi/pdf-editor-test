'use client';

import React, { useState, useCallback, useRef } from 'react';
import { pdfjs, Document, Page } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { Upload, Download, Type, Grid, Plus, Trash2 } from 'lucide-react';

// Set up the worker for react-pdf
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

interface TextElement {
  id: string;
  type: 'text';
  content: string;
  x: number;
  y: number;
  page: number;
  fontSize: number;
  color: string;
  fontFamily: string;
}

interface TableElement {
  id: string;
  type: 'table';
  x: number;
  y: number;
  page: number;
  rows: string[][];
  colWidths: number[];
  fontSize: number;
  color: string;
}

type Element = TextElement | TableElement;

export default function PdfEditor() {
  const [file, setFile] = useState<File | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [elements, setElements] = useState<Element[]>([]);
  const [selectedElement, setSelectedElement] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const onFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files[0]) {
      setFile(files[0]);
      setElements([]);
    }
  };

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
  };

  const addText = (pageIndex: number) => {
    const newText: TextElement = {
      id: Math.random().toString(36).substr(2, 9),
      type: 'text',
      content: 'New Text',
      x: 50,
      y: 50,
      page: pageIndex,
      fontSize: 12,
      color: '#000000',
      fontFamily: 'Helvetica',
    };
    setElements([...elements, newText]);
    setSelectedElement(newText.id);
  };

  const addTable = (pageIndex: number) => {
    const newTable: TableElement = {
      id: Math.random().toString(36).substr(2, 9),
      type: 'table',
      x: 50,
      y: 100,
      page: pageIndex,
      rows: [['Cell 1', 'Cell 2'], ['Cell 3', 'Cell 4']],
      colWidths: [100, 100],
      fontSize: 10,
      color: '#000000',
    };
    setElements([...elements, newTable]);
    setSelectedElement(newTable.id);
  };

  const updateElement = (id: string, updates: Partial<Element>) => {
    setElements(elements.map(el => el.id === id ? { ...el, ...updates } as Element : el));
  };

  const deleteElement = (id: string) => {
    setElements(elements.filter(el => el.id !== id));
    if (selectedElement === id) setSelectedElement(null);
  };

  const [isDragging, setIsDragging] = useState<string | null>(null);
  const dragOffset = useRef({ x: 0, y: 0 });

  const startDragging = (id: string, e: React.MouseEvent) => {
    setIsDragging(id);
    setSelectedElement(id);
    const el = elements.find(e => e.id === id);
    if (el) {
      dragOffset.current = {
        x: e.clientX - el.x,
        y: e.clientY - el.y
      };
    }
  };

  const onMouseMove = (e: React.MouseEvent) => {
    if (isDragging) {
      const newX = e.clientX - dragOffset.current.x;
      const newY = e.clientY - dragOffset.current.y;
      updateElement(isDragging, { x: newX, y: newY });
    }
  };

  const onMouseUp = () => {
    setIsDragging(null);
  };

  const addColumn = (id: string) => {
    const el = elements.find(e => e.id === id) as TableElement;
    if (!el) return;
    const newRows = el.rows.map(row => [...row, 'New']);
    const newColWidths = [...el.colWidths, 100];
    updateElement(id, { rows: newRows, colWidths: newColWidths });
  };

  const removeRow = (id: string, rowIndex: number) => {
    const el = elements.find(e => e.id === id) as TableElement;
    if (!el || el.rows.length <= 1) return;
    const newRows = el.rows.filter((_, i) => i !== rowIndex);
    updateElement(id, { rows: newRows });
  };

  const removeColumn = (id: string, colIndex: number) => {
    const el = elements.find(e => e.id === id) as TableElement;
    if (!el || el.colWidths.length <= 1) return;
    const newRows = el.rows.map(row => row.filter((_, i) => i !== colIndex));
    const newColWidths = el.colWidths.filter((_, i) => i !== colIndex);
    updateElement(id, { rows: newRows, colWidths: newColWidths });
  };

  const addTextFromSelection = (pageIndex: number) => {
    const selection = window.getSelection();
    if (selection && selection.toString()) {
      const range = selection.getRangeAt(0);
      const rect = range.getBoundingClientRect();
      const pageEl = (range.startContainer.parentElement as HTMLElement).closest('.react-pdf__Page');
      if (pageEl) {
        const pageRect = pageEl.getBoundingClientRect();
        const x = rect.left - pageRect.left;
        const y = rect.top - pageRect.top;
        
        const newText: TextElement = {
          id: Math.random().toString(36).substr(2, 9),
          type: 'text',
          content: selection.toString(),
          x,
          y,
          page: pageIndex,
          fontSize: 12,
          color: '#000000',
          fontFamily: 'Helvetica',
        };
        setElements([...elements, newText]);
        setSelectedElement(newText.id);
        selection.removeAllRanges();
      }
    }
  };

  const downloadPdf = async () => {
    if (!file) return;

    const arrayBuffer = await file.arrayBuffer();
    const pdfDoc = await PDFDocument.load(arrayBuffer);
    const pages = pdfDoc.getPages();

    // Mapping for standard fonts
    const fontMap: Record<string, any> = {
      'Helvetica': await pdfDoc.embedFont(StandardFonts.Helvetica),
      'Helvetica-Bold': await pdfDoc.embedFont(StandardFonts.HelveticaBold),
      'Times-Roman': await pdfDoc.embedFont(StandardFonts.TimesRoman),
      'Courier': await pdfDoc.embedFont(StandardFonts.Courier),
    };

    const hexToRgb = (hex: string) => {
      const r = parseInt(hex.slice(1, 3), 16) / 255;
      const g = parseInt(hex.slice(3, 5), 16) / 255;
      const b = parseInt(hex.slice(5, 7), 16) / 255;
      return rgb(r, g, b);
    };

    for (const el of elements) {
      const page = pages[el.page];
      const { height } = page.getSize();
      const fontFamily = el.type === 'text' ? (el as TextElement).fontFamily : 'Helvetica';
      const font = fontMap[fontFamily as keyof typeof fontMap] || fontMap['Helvetica'];
      const color = hexToRgb(el.color);

      if (el.type === 'text') {
        page.drawText(el.content, {
          x: el.x,
          y: height - el.y - el.fontSize, // Adjusted for baseline
          size: el.fontSize,
          font: font,
          color: color,
        });
      } else if (el.type === 'table') {
        let currentY = height - el.y;
        const rowHeight = el.fontSize + 10;
        
        el.rows.forEach((row) => {
          let currentX = el.x;
          row.forEach((cell, colIndex) => {
            const width = el.colWidths[colIndex];
            page.drawRectangle({
              x: currentX,
              y: currentY - rowHeight,
              width: width,
              height: rowHeight,
              borderColor: rgb(0, 0, 0),
              borderWidth: 1,
            });
            page.drawText(cell, {
              x: currentX + 5,
              y: currentY - rowHeight + 5,
              size: el.fontSize,
              font: font,
              color: color,
            });
            currentX += width;
          });
          currentY -= rowHeight;
        });
      }
    }

    const pdfBytes = await pdfDoc.save();
    const blob = new Blob([pdfBytes as any], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `edited_${file.name}`;
    link.click();
  };

  return (
    <div 
      className="flex flex-col h-screen bg-gray-100 select-text"
      onMouseMove={onMouseMove}
      onMouseUp={onMouseUp}
    >
      <header className="bg-white border-b p-4 flex justify-between items-center">
        <h1 className="text-xl font-bold italic text-blue-800">Gemini PDF Editor</h1>
        <div className="flex gap-2">
          <input
            type="file"
            accept=".pdf"
            onChange={onFileChange}
            ref={fileInputRef}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 transition"
          >
            <Upload size={18} /> Upload PDF
          </button>
          {file && (
            <button
              onClick={downloadPdf}
              className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 transition"
            >
              <Download size={18} /> Download
            </button>
          )}
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <aside className="w-80 bg-white border-r p-4 overflow-y-auto">
          <h2 className="font-semibold mb-4 text-gray-700 border-b pb-2">Toolbar</h2>
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] uppercase font-bold text-gray-400">Target Page</label>
              <input 
                type="number" 
                min="1" 
                max={numPages} 
                defaultValue="1"
                id="pageSelector"
                className="border rounded p-1 text-sm outline-none focus:ring-1 focus:ring-blue-400"
              />
            </div>
            <div className="grid grid-cols-1 gap-2">
              <button
                disabled={!file}
                onClick={() => {
                  const pageNum = parseInt((document.getElementById('pageSelector') as HTMLInputElement).value) - 1;
                  addText(pageNum >= 0 && pageNum < numPages ? pageNum : 0);
                }}
                className="flex items-center gap-2 w-full p-2 border rounded hover:bg-gray-50 disabled:opacity-50 transition text-sm"
              >
                <Type size={16} /> Add Text Overlay
              </button>
              <button
                disabled={!file}
                onClick={() => {
                  const pageNum = parseInt((document.getElementById('pageSelector') as HTMLInputElement).value) - 1;
                  addTextFromSelection(pageNum >= 0 && pageNum < numPages ? pageNum : 0);
                }}
                className="flex items-center gap-2 w-full p-2 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 disabled:opacity-50 transition text-xs font-medium"
              >
                <Plus size={14} /> Capture Selected Text
              </button>
              <button
                disabled={!file}
                onClick={() => {
                  const pageNum = parseInt((document.getElementById('pageSelector') as HTMLInputElement).value) - 1;
                  addTable(pageNum >= 0 && pageNum < numPages ? pageNum : 0);
                }}
                className="flex items-center gap-2 w-full p-2 border rounded hover:bg-gray-50 disabled:opacity-50 transition text-sm"
              >
                <Grid size={16} /> Add Table Overlay
              </button>
            </div>
          </div>

          {selectedElement && (
            <div className="mt-8 border-t pt-4 bg-gray-50/50 p-4 rounded-xl border border-gray-200 shadow-inner">
              <h3 className="font-semibold mb-4 text-gray-800 flex items-center gap-2 text-sm">
                Styling & Content
              </h3>
              
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-gray-500">Text Content</label>
                  <textarea
                    className="border p-2 rounded w-full bg-white focus:ring-2 focus:ring-blue-500 outline-none transition text-sm"
                    rows={3}
                    value={(elements.find(el => el.id === selectedElement) as any).content || ''}
                    onChange={(e) => updateElement(selectedElement, { content: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-gray-500">Font Size</label>
                    <input 
                      type="number"
                      className="border rounded p-1 text-sm bg-white"
                      value={(elements.find(el => el.id === selectedElement) as any).fontSize}
                      onChange={(e) => updateElement(selectedElement, { fontSize: parseInt(e.target.value) })}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[10px] uppercase font-bold text-gray-500">Color</label>
                    <input 
                      type="color"
                      className="w-full h-8 rounded border bg-white p-1"
                      value={(elements.find(el => el.id === selectedElement) as any).color}
                      onChange={(e) => updateElement(selectedElement, { color: e.target.value })}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[10px] uppercase font-bold text-gray-500">Font Family</label>
                  <select 
                    className="border rounded p-1 text-sm bg-white outline-none"
                    value={(elements.find(el => el.id === selectedElement) as any).fontFamily || 'Helvetica'}
                    onChange={(e) => updateElement(selectedElement, { fontFamily: e.target.value })}
                  >
                    <option value="Helvetica">Helvetica</option>
                    <option value="Helvetica-Bold">Helvetica Bold</option>
                    <option value="Times-Roman">Times New Roman</option>
                    <option value="Courier">Courier</option>
                  </select>
                </div>

                {elements.find(el => el.id === selectedElement)?.type === 'table' && (
                  <div className="space-y-2 border-t pt-2">
                    <p className="text-[10px] uppercase font-bold text-gray-500">Table Actions</p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => {
                          const el = elements.find(e => e.id === selectedElement) as TableElement;
                          const newRow = new Array(el.rows[0].length).fill('New Cell');
                          updateElement(selectedElement, { rows: [...el.rows, newRow] });
                        }}
                        className="flex items-center justify-center gap-1 p-1 bg-white border rounded text-[10px] hover:bg-blue-50 transition"
                      >
                        <Plus size={10} /> Row
                      </button>
                      <button
                        onClick={() => addColumn(selectedElement)}
                        className="flex items-center justify-center gap-1 p-1 bg-white border rounded text-[10px] hover:bg-blue-50 transition"
                      >
                        <Plus size={10} /> Col
                      </button>
                    </div>
                  </div>
                )}

                <button
                  onClick={() => deleteElement(selectedElement)}
                  className="mt-2 flex items-center justify-center gap-2 w-full p-2 bg-red-50 text-red-600 border border-red-200 rounded hover:bg-red-100 transition text-xs font-semibold"
                >
                  <Trash2 size={14} /> Remove Element
                </button>
              </div>
            </div>
          )}
        </aside>

        <main className="flex-1 bg-gray-200 overflow-auto p-8 relative scrollbar-thin scrollbar-thumb-gray-400">
          {file ? (
            <div className="inline-block relative shadow-2xl mx-auto">
              <Document
                file={file}
                onLoadSuccess={onDocumentLoadSuccess}
                className="max-w-full"
              >
                {Array.from(new Array(numPages), (el, index) => (
                  <div key={`page_${index + 1}`} className="mb-8 relative bg-white border-8 border-white shadow-lg">
                    <Page
                      pageNumber={index + 1}
                      renderAnnotationLayer={false}
                      renderTextLayer={true}
                    />
                    {elements
                      .filter((el) => el.page === index)
                      .map((el) => (
                        <div
                          key={el.id}
                          className={`absolute cursor-move group select-none ${
                            selectedElement === el.id ? 'ring-2 ring-blue-500 z-50' : 'hover:ring-1 hover:ring-blue-300'
                          }`}
                          style={{ 
                            left: el.x, 
                            top: el.y,
                            color: el.color,
                            fontSize: `${el.fontSize}px`,
                            fontFamily: el.type === 'text' ? (el as TextElement).fontFamily : 'Helvetica'
                          }}
                          onMouseDown={(e) => {
                            e.stopPropagation();
                            startDragging(el.id, e);
                          }}
                        >
                          {el.type === 'text' ? (
                            <div className="p-1 min-w-[20px] whitespace-pre-wrap">
                              {el.content}
                            </div>
                          ) : (
                            <div className="bg-white/80 shadow-sm overflow-hidden border border-gray-300">
                              <table className="border-collapse">
                                <tbody>
                                  {el.rows.map((row, rowIndex) => (
                                    <tr key={rowIndex}>
                                      {row.map((cell, colIndex) => (
                                        <td
                                          key={colIndex}
                                          className="border border-gray-400 p-0"
                                          style={{ width: el.colWidths[colIndex] }}
                                        >
                                          <input
                                            className="w-full bg-transparent px-2 py-1 outline-none focus:bg-blue-50/50"
                                            style={{ color: el.color, fontSize: `${el.fontSize}px` }}
                                            value={cell}
                                            onChange={(e) => {
                                              const newRows = [...el.rows];
                                              newRows[rowIndex][colIndex] = e.target.value;
                                              updateElement(el.id, { rows: newRows });
                                            }}
                                            onMouseDown={(e) => e.stopPropagation()}
                                          />
                                        </td>
                                      ))}
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      ))}
                  </div>
                ))}
              </Document>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-gray-400 gap-4">
              <div className="p-8 border-4 border-dashed border-gray-300 rounded-2xl flex flex-col items-center">
                <Upload size={48} className="mb-4 text-gray-300" />
                <p className="text-xl font-medium">Upload a PDF to start editing</p>
                <p className="text-sm">Select text in the PDF and click "Capture" to edit it.</p>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
