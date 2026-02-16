'use client';

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { pdfjs, Document, Page } from 'react-pdf';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';
import { PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { Upload, Download, Type, Grid, Plus, Trash2, FileUp, MousePointer2 } from 'lucide-react';

// Set up the worker for react-pdf
pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

interface TextElement {
  id: string;
  type: 'text';
  content: string;
  x: number;
  y: number;
  width: number;
  height: number;
  page: number;
  fontSize: number;
  color: string;
  fontFamily: string;
  isReplacement?: boolean;
}

interface TableElement {
  id: string;
  type: 'table';
  x: number;
  y: number;
  width: number;
  height: number;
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
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [editMode, setEditMode] = useState<'select' | 'draw-text' | 'draw-table'>('select');
  const [drawingState, setDrawingState] = useState<{ startX: number, startY: number, currentX: number, currentY: number, page: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const onFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files[0]) {
      setFile(files[0]);
      setElements([]);
    }
  };

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const files = e.dataTransfer.files;
    if (files && files[0] && files[0].type === 'application/pdf') {
      setFile(files[0]);
      setElements([]);
    }
  };

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
  };

  const handlePageMouseDown = (e: React.MouseEvent, pageIndex: number) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (editMode === 'select') {
      const target = e.target as HTMLElement;
      if (target.classList.contains('react-pdf__Page__textContent') || target.tagName === 'SPAN') {
        const textSpan = target.tagName === 'SPAN' ? target : null;
        if (textSpan) {
          const sRect = textSpan.getBoundingClientRect();
          const pRect = e.currentTarget.getBoundingClientRect();
          const newText: TextElement = {
            id: Math.random().toString(36).substr(2, 9),
            type: 'text',
            content: textSpan.innerText,
            x: sRect.left - pRect.left,
            y: sRect.top - pRect.top,
            width: sRect.width,
            height: sRect.height,
            page: pageIndex,
            fontSize: parseFloat(window.getComputedStyle(textSpan).fontSize),
            color: '#000000',
            fontFamily: 'Helvetica',
            isReplacement: true,
          };
          setElements(prev => [...prev, newText]);
          setSelectedElement(newText.id);
          return;
        }
      }
      setSelectedElement(null);
    } else {
      setDrawingState({
        startX: x,
        startY: y,
        currentX: x,
        currentY: y,
        page: pageIndex
      });
    }
  };

  useEffect(() => {
    const handleGlobalMouseMove = (e: MouseEvent) => {
      if (drawingState) {
        const pageEls = document.querySelectorAll('.react-pdf__Page');
        const pageEl = pageEls[drawingState.page];
        if (pageEl) {
          const rect = pageEl.getBoundingClientRect();
          setDrawingState(prev => prev ? ({
            ...prev,
            currentX: e.clientX - rect.left,
            currentY: e.clientY - rect.top
          }) : null);
        }
      }
    };

    const handleGlobalMouseUp = () => {
      if (drawingState) {
        const { startX, startY, currentX, currentY, page } = drawingState;
        const width = Math.abs(currentX - startX);
        const height = Math.abs(currentY - startY);
        const x = Math.min(startX, currentX);
        const y = Math.min(startY, currentY);

        if (width > 5 && height > 5) {
          if (editMode === 'draw-text') {
            const newText: TextElement = {
              id: Math.random().toString(36).substr(2, 9),
              type: 'text',
              content: 'New Text',
              x, y, width, height, page,
              fontSize: 12,
              color: '#000000',
              fontFamily: 'Helvetica',
            };
            setElements(prev => [...prev, newText]);
            setSelectedElement(newText.id);
          } else if (editMode === 'draw-table') {
            const newTable: TableElement = {
              id: Math.random().toString(36).substr(2, 9),
              type: 'table',
              x, y, width, height, page,
              rows: [['Cell 1', 'Cell 2'], ['Cell 3', 'Cell 4']],
              colWidths: [width / 2, width / 2],
              fontSize: 10,
              color: '#000000',
            };
            setElements(prev => [...prev, newTable]);
            setSelectedElement(newTable.id);
          }
          setEditMode('select');
        }
        setDrawingState(null);
      }
    };

    if (drawingState) {
      window.addEventListener('mousemove', handleGlobalMouseMove);
      window.addEventListener('mouseup', handleGlobalMouseUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleGlobalMouseMove);
      window.removeEventListener('mouseup', handleGlobalMouseUp);
    };
  }, [drawingState, editMode]);

  const [isDragging, setIsDragging] = useState<string | null>(null);
  const dragOffset = useRef({ x: 0, y: 0 });

  const startDragging = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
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

  useEffect(() => {
    const handleDraggingMove = (e: MouseEvent) => {
      if (isDragging) {
        const newX = e.clientX - dragOffset.current.x;
        const newY = e.clientY - dragOffset.current.y;
        setElements(prev => prev.map(el => el.id === isDragging ? { ...el, x: newX, y: newY } : el));
      }
    };
    const handleDraggingUp = () => setIsDragging(null);

    if (isDragging) {
      window.addEventListener('mousemove', handleDraggingMove);
      window.addEventListener('mouseup', handleDraggingUp);
    }
    return () => {
      window.removeEventListener('mousemove', handleDraggingMove);
      window.removeEventListener('mouseup', handleDraggingUp);
    };
  }, [isDragging]);

  const updateElement = (id: string, updates: Partial<Element>) => {
    setElements(prev => prev.map(el => el.id === id ? { ...el, ...updates } as Element : el));
  };

  const deleteElement = (id: string) => {
    setElements(prev => prev.filter(el => el.id !== id));
    if (selectedElement === id) setSelectedElement(null);
  };

  const addColumn = (id: string) => {
    const el = elements.find(e => e.id === id) as TableElement;
    if (!el) return;
    const newRows = el.rows.map(row => [...row, 'New']);
    const newColWidths = [...el.colWidths, 80];
    updateElement(id, { rows: newRows, colWidths: newColWidths, width: el.width + 80 });
  };

  const downloadPdf = async () => {
    if (!file) return;

    const arrayBuffer = await file.arrayBuffer();
    const pdfDoc = await PDFDocument.load(arrayBuffer);
    const pages = pdfDoc.getPages();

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
        const textEl = el as TextElement;
        if (textEl.isReplacement) {
          page.drawRectangle({
            x: textEl.x,
            y: height - textEl.y - textEl.height,
            width: textEl.width,
            height: textEl.height,
            color: rgb(1, 1, 1),
          });
        }

        page.drawText(textEl.content, {
          x: textEl.x,
          y: height - textEl.y - textEl.fontSize,
          size: textEl.fontSize,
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
              color: rgb(1, 1, 1),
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
      className={`flex flex-col h-screen select-text transition-colors ${
        isDraggingFile ? 'bg-blue-50' : 'bg-gray-100'
      }`}
      onDragOver={(e) => { e.preventDefault(); setIsDraggingFile(true); }}
      onDragLeave={() => setIsDraggingFile(false)}
      onDrop={handleFileDrop}
    >
      <header className="bg-white border-b p-4 flex justify-between items-center shadow-sm z-30">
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
            className="flex items-center gap-2 bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 transition font-medium"
          >
            <Upload size={18} /> Upload PDF
          </button>
          {file && (
            <button
              onClick={downloadPdf}
              className="flex items-center gap-2 bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700 transition font-medium"
            >
              <Download size={18} /> Download
            </button>
          )}
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden">
        <aside className="w-80 bg-white border-r p-4 overflow-y-auto shadow-inner z-20">
          <h2 className="font-bold mb-4 text-gray-900 border-b-2 border-gray-100 pb-2 uppercase text-xs tracking-widest">
            Tools
          </h2>
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-1 gap-2">
              <button
                onClick={() => setEditMode('select')}
                className={`flex items-center gap-2 w-full p-2.5 border-2 rounded transition text-sm font-bold ${
                  editMode === 'select' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-800 border-gray-100 hover:bg-gray-50'
                }`}
              >
                <MousePointer2 size={16} /> Select & Move
              </button>
              <button
                disabled={!file}
                onClick={() => setEditMode('draw-text')}
                className={`flex items-center gap-2 w-full p-2.5 border-2 rounded transition text-sm font-bold ${
                  editMode === 'draw-text' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-800 border-gray-100 hover:bg-gray-50'
                }`}
              >
                <Type size={16} className={editMode === 'draw-text' ? '' : 'text-blue-600'} /> Draw Text Area
              </button>
              <button
                disabled={!file}
                onClick={() => setEditMode('draw-table')}
                className={`flex items-center gap-2 w-full p-2.5 border-2 rounded transition text-sm font-bold ${
                  editMode === 'draw-table' ? 'bg-blue-600 text-white border-blue-600' : 'bg-white text-gray-800 border-gray-100 hover:bg-gray-50'
                }`}
              >
                <Grid size={16} className={editMode === 'draw-table' ? '' : 'text-blue-600'} /> Draw Table Area
              </button>
            </div>
          </div>

          {selectedElement && (
            <div className="mt-8 border-t-2 border-blue-100 pt-4 bg-blue-50/30 p-4 rounded-xl shadow-sm border border-blue-50">
              <h3 className="font-bold mb-4 text-blue-900 flex items-center gap-2 text-sm uppercase tracking-tight">
                Element Styling
              </h3>
              
              <div className="flex flex-col gap-4">
                <div className="flex flex-col gap-1">
                  <label className="text-[11px] uppercase font-bold text-gray-900">Content</label>
                  <textarea
                    className="border-2 border-gray-200 p-2 rounded-lg w-full bg-white focus:border-blue-500 outline-none transition text-sm text-gray-900 font-medium"
                    rows={3}
                    value={(elements.find(el => el.id === selectedElement) as any).content || ''}
                    onChange={(e) => updateElement(selectedElement, { content: e.target.value })}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] uppercase font-bold text-gray-900">Size</label>
                    <input 
                      type="number"
                      className="border-2 border-gray-200 rounded-lg p-1.5 text-sm bg-white text-gray-900 font-bold outline-none focus:border-blue-400"
                      value={(elements.find(el => el.id === selectedElement) as any).fontSize}
                      onChange={(e) => updateElement(selectedElement, { fontSize: parseInt(e.target.value) })}
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="text-[11px] uppercase font-bold text-gray-900">Color</label>
                    <input 
                      type="color"
                      className="w-full h-9 rounded-lg border-2 border-gray-200 bg-white p-1 cursor-pointer"
                      value={(elements.find(el => el.id === selectedElement) as any).color}
                      onChange={(e) => updateElement(selectedElement, { color: e.target.value })}
                    />
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-[11px] uppercase font-bold text-gray-900">Font</label>
                  <select 
                    className="border-2 border-gray-200 rounded-lg p-1.5 text-sm bg-white outline-none focus:border-blue-400 text-gray-900 font-bold cursor-pointer"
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
                  <div className="space-y-2 border-t-2 border-gray-200 pt-2">
                    <p className="text-[11px] uppercase font-bold text-gray-900">Table Controls</p>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        onClick={() => {
                          const el = elements.find(e => e.id === selectedElement) as TableElement;
                          const newRow = new Array(el.rows[0].length).fill('New');
                          updateElement(selectedElement, { rows: [...el.rows, newRow] });
                        }}
                        className="flex items-center justify-center gap-1 p-2 bg-white border-2 border-gray-100 rounded-lg text-xs font-bold text-gray-800 hover:bg-blue-50 transition"
                      >
                        <Plus size={12} /> Row
                      </button>
                      <button
                        onClick={() => {
                          const el = elements.find(e => e.id === selectedElement) as TableElement;
                          const newRows = el.rows.map(row => [...row, 'New']);
                          updateElement(selectedElement, { rows: newRows, colWidths: [...el.colWidths, 80], width: el.width + 80 });
                        }}
                        className="flex items-center justify-center gap-1 p-2 bg-white border-2 border-gray-100 rounded-lg text-xs font-bold text-gray-800 hover:bg-blue-50 transition"
                      >
                        <Plus size={12} /> Col
                      </button>
                    </div>
                  </div>
                )}

                <button
                  onClick={() => deleteElement(selectedElement)}
                  className="mt-2 flex items-center justify-center gap-2 w-full p-2.5 bg-red-50 text-red-700 border-2 border-red-100 rounded-lg hover:bg-red-100 transition text-xs font-bold shadow-sm"
                >
                  <Trash2 size={14} /> Remove Element
                </button>
              </div>
            </div>
          )}
        </aside>

        <main className="flex-1 bg-gray-200 overflow-auto p-8 relative scrollbar-thin scrollbar-thumb-gray-400 select-none">
          {file ? (
            <div className="inline-block relative shadow-2xl mx-auto">
              <Document
                file={file}
                onLoadSuccess={onDocumentLoadSuccess}
                className="max-w-full"
              >
                {Array.from(new Array(numPages), (el, index) => (
                  <div 
                    key={`page_${index + 1}`} 
                    className={`mb-8 relative bg-white border-8 border-white shadow-lg ${
                      editMode !== 'select' ? 'cursor-crosshair' : ''
                    }`}
                    onMouseDown={(e) => handlePageMouseDown(e, index)}
                  >
                    <Page
                      pageNumber={index + 1}
                      renderAnnotationLayer={false}
                      renderTextLayer={true}
                    />
                    
                    {/* Interaction Overlay for Drawing */}
                    {editMode !== 'select' && (
                      <div className="absolute inset-0 z-40 bg-transparent" />
                    )}

                    {/* Drawing Preview */}
                    {drawingState && drawingState.page === index && (
                      <div 
                        className="absolute border-2 border-blue-500 bg-blue-500/10 z-50 pointer-events-none"
                        style={{
                          left: Math.min(drawingState.startX, drawingState.currentX),
                          top: Math.min(drawingState.startY, drawingState.currentY),
                          width: Math.abs(drawingState.currentX - drawingState.startX),
                          height: Math.abs(drawingState.currentY - drawingState.startY)
                        }}
                      />
                    )}

                    {/* Overlay Elements */}
                    <div className="absolute inset-0 z-10 pointer-events-none">
                      {elements
                        .filter((el) => el.page === index)
                        .map((el) => (
                          <div
                            key={el.id}
                            className={`absolute pointer-events-auto cursor-move transition-shadow ${
                              selectedElement === el.id ? 'ring-4 ring-blue-500 z-50 shadow-2xl' : 'hover:ring-2 hover:ring-blue-300'
                            }`}
                            style={{ 
                              left: el.x, 
                              top: el.y,
                              width: el.width,
                              height: el.height,
                              color: el.color,
                              fontSize: `${el.fontSize}px`,
                              fontFamily: el.type === 'text' ? (el as TextElement).fontFamily : 'Helvetica'
                            }}
                            onMouseDown={(e) => startDragging(el.id, e)}
                          >
                            {el.type === 'text' ? (
                              <div className={`p-1 min-w-[20px] h-full whitespace-pre-wrap ${el.isReplacement ? 'bg-white shadow-sm border border-dashed border-blue-200' : 'bg-transparent'}`}>
                                {el.content}
                              </div>
                            ) : (
                              <div className="bg-white shadow-sm overflow-hidden border-2 border-gray-300 h-full w-full">
                                <table className="border-collapse w-full h-full">
                                  <tbody>
                                    {el.rows.map((row, rowIndex) => (
                                      <tr key={rowIndex}>
                                        {row.map((cell, colIndex) => (
                                          <td
                                            key={colIndex}
                                            className="border border-gray-400 p-0"
                                            style={{ width: (el as TableElement).colWidths[colIndex] }}
                                          >
                                            <input
                                              className="w-full bg-transparent px-2 py-1 outline-none focus:bg-blue-100/50 h-full"
                                              style={{ color: el.color, fontSize: `${el.fontSize}px` }}
                                              value={cell}
                                              onChange={(e) => {
                                                const newRows = [...(el as TableElement).rows];
                                                newRows[rowIndex][colIndex] = e.target.value;
                                                updateElement(el.id, { rows: newRows });
                                              }}
                                              onMouseDown={(e) => {
                                                e.stopPropagation();
                                                setSelectedElement(el.id);
                                              }}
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
                  </div>
                ))}
              </Document>
            </div>
          ) : (
            <div 
              className={`flex flex-col items-center justify-center h-full transition-all border-4 border-dashed rounded-3xl mx-20 my-10 ${
                isDraggingFile ? 'bg-blue-100 border-blue-500' : 'bg-gray-50 border-gray-300'
              }`}
            >
              <div className="flex flex-col items-center gap-4 text-center p-12">
                <FileUp size={80} className={isDraggingFile ? 'text-blue-600' : 'text-gray-300'} />
                <div>
                  <p className="text-2xl font-bold text-gray-800">Drag & Drop PDF here</p>
                  <p className="text-gray-600 mt-2 font-medium text-lg">Select a tool and draw on the page to create elements</p>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
