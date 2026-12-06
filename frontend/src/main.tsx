import React from "react";
import ReactDOM from "react-dom/client";

import { RouterProvider, createBrowserRouter } from "react-router-dom";

import {
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";

import App from "./App";
import "./index.css";

// Create TanStack Query client
const queryClient = new QueryClient();

// Data router só para poder usar o useBlocker (avisar antes de sair com alterações por guardar).
// As rotas continuam declaradas com <Routes> no App.
const router = createBrowserRouter([{ path: "*", element: <App /> }]);

ReactDOM.createRoot(
  document.getElementById("root")!
).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </React.StrictMode>
);