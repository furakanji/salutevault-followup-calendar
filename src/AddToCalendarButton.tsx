import React, { useState, useRef, useEffect } from 'react';
import { Calendar, ChevronDown, Check, ExternalLink, Download } from 'lucide-react';
import {
  FollowUpCalendarEvent,
  downloadFollowUpICS,
  createGoogleCalendarUrl,
  createOutlookWebUrl,
  createOffice365Url
} from './followUpCalendar';

interface AddToCalendarButtonProps {
  event: FollowUpCalendarEvent;
  className?: string;
  buttonLabel?: string;
}

export const AddToCalendarButton: React.FC<AddToCalendarButtonProps> = ({
  event,
  className = '',
  buttonLabel = 'Aggiungi al Calendario'
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [downloadSuccess, setDownloadSuccess] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleDownloadIcs = () => {
    downloadFollowUpICS(event);
    setDownloadSuccess(true);
    setTimeout(() => {
      setDownloadSuccess(false);
      setIsOpen(false);
    }, 1200);
  };

  const googleUrl = createGoogleCalendarUrl(event);
  const outlookUrl = createOutlookWebUrl(event);
  const office365Url = createOffice365Url(event);

  return (
    <div className={`relative inline-block text-left ${className}`} ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-haspopup="true"
        aria-expanded={isOpen}
        className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-600 rounded-xl hover:bg-blue-700 active:scale-[0.98] shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
      >
        <Calendar className="w-4 h-4" />
        <span>{buttonLabel}</span>
        <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className="absolute right-0 z-50 w-72 mt-2 origin-top-right bg-white rounded-2xl shadow-xl ring-1 ring-black/5 divide-y divide-slate-100 p-1.5 animate-in fade-in zoom-in-95 duration-100">
          <div className="py-1">
            {/* Google Calendar */}
            <a
              href={googleUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setIsOpen(false)}
              className="flex items-center justify-between px-3 py-2.5 text-xs text-slate-700 hover:bg-slate-50 hover:text-blue-600 rounded-xl transition-colors group"
            >
              <div className="flex items-center gap-3">
                <span className="flex items-center justify-center w-7 h-7 font-bold text-xs text-red-600 bg-red-50 rounded-lg">
                  G
                </span>
                <div>
                  <p className="font-semibold text-slate-800 group-hover:text-blue-600">Google Calendar</p>
                  <p className="text-[11px] text-slate-400">Apre sul browser</p>
                </div>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600" />
            </a>

            {/* Apple Calendar / iCal */}
            <button
              type="button"
              onClick={handleDownloadIcs}
              className="w-full flex items-center justify-between px-3 py-2.5 text-xs text-slate-700 hover:bg-slate-50 hover:text-blue-600 rounded-xl transition-colors text-left group"
            >
              <div className="flex items-center gap-3">
                <span className="flex items-center justify-center w-7 h-7 font-bold text-xs text-slate-800 bg-slate-100 rounded-lg">
                  
                </span>
                <div>
                  <p className="font-semibold text-slate-800 group-hover:text-blue-600">Apple Calendar / iCal</p>
                  <p className="text-[11px] text-slate-400">Scarica file .ics con allarme</p>
                </div>
              </div>
              {downloadSuccess ? (
                <Check className="w-4 h-4 text-emerald-600" />
              ) : (
                <Download className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600" />
              )}
            </button>

            {/* Outlook Web */}
            <a
              href={outlookUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setIsOpen(false)}
              className="flex items-center justify-between px-3 py-2.5 text-xs text-slate-700 hover:bg-slate-50 hover:text-blue-600 rounded-xl transition-colors group"
            >
              <div className="flex items-center gap-3">
                <span className="flex items-center justify-center w-7 h-7 font-bold text-xs text-blue-600 bg-blue-50 rounded-lg">
                  O
                </span>
                <div>
                  <p className="font-semibold text-slate-800 group-hover:text-blue-600">Outlook Web</p>
                  <p className="text-[11px] text-slate-400">outlook.live.com</p>
                </div>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600" />
            </a>

            {/* Microsoft 365 */}
            <a
              href={office365Url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setIsOpen(false)}
              className="flex items-center justify-between px-3 py-2.5 text-xs text-slate-700 hover:bg-slate-50 hover:text-blue-600 rounded-xl transition-colors group"
            >
              <div className="flex items-center gap-3">
                <span className="flex items-center justify-center w-7 h-7 font-bold text-xs text-indigo-700 bg-indigo-50 rounded-lg">
                  365
                </span>
                <div>
                  <p className="font-semibold text-slate-800 group-hover:text-blue-600">Microsoft 365</p>
                  <p className="text-[11px] text-slate-400">Account lavoro o università</p>
                </div>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600" />
            </a>
          </div>
        </div>
      )}
    </div>
  );
};
