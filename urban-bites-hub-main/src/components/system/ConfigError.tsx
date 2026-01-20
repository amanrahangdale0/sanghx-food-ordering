import React from "react";
import { AlertCircle } from "lucide-react";

export const ConfigError = () => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <div className="max-w-md w-full bg-white rounded-lg shadow-lg p-8 text-center">
        <div className="mx-auto w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-6">
          <AlertCircle className="w-8 h-8 text-red-600" />
        </div>
        <h1 className="text-2xl font-bold text-gray-900 mb-2">Configuration Error</h1>
        <p className="text-gray-600 mb-6">
          The application cannot start because the Supabase configuration is missing.
        </p>
        
        <div className="bg-gray-100 p-4 rounded text-left text-sm font-mono overflow-x-auto mb-6">
          <p className="text-gray-700 font-semibold mb-2">Missing Environment Variables:</p>
          <ul className="list-disc pl-5 space-y-1">
            {!import.meta.env.VITE_SUPABASE_URL && (
              <li className="text-red-600">VITE_SUPABASE_URL</li>
            )}
            {!import.meta.env.VITE_SUPABASE_ANON_KEY && (
              <li className="text-red-600">VITE_SUPABASE_ANON_KEY</li>
            )}
          </ul>
        </div>

        <div className="text-left text-sm text-gray-600">
          <p className="font-semibold mb-2">How to fix (Vercel):</p>
          <ol className="list-decimal pl-5 space-y-2">
            <li>Go to your Vercel Project Settings</li>
            <li>Navigate to <strong>Environment Variables</strong></li>
            <li>Add the missing variables listed above</li>
            <li>Redeploy your application</li>
          </ol>
        </div>
      </div>
    </div>
  );
};
