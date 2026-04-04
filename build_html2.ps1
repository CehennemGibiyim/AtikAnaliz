$content = [System.IO.File]::ReadAllText("c:\Users\cerrahi1.doktor\Downloads\AtikAnaliz-master\src\AtikAnaliz.jsx", [System.Text.Encoding]::UTF8)
$content = $content -replace 'import \{ useState, useEffect, useRef, createContext, useContext, useMemo \} from "react";', 'const { useState, useEffect, useRef, createContext, useContext, useMemo } = React;'
$content = $content -replace 'export default function', 'function'

$html = @"
<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8">
  <title>Atik Analiz</title>
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=0">
  <script src="https://unpkg.com/react@18/umd/react.production.min.js" crossorigin></script>
  <script src="https://unpkg.com/react-dom@18/umd/react-dom.production.min.js" crossorigin></script>
  <script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>
  <style>
    body { background-color: #030509; margin: 0; padding: 0; }
  </style>
</head>
<body>
  <div id="root"></div>
  <script type="text/babel">
$content

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<ATIKAnaliz />);
  </script>
</body>
</html>
"@

[System.IO.File]::WriteAllText("c:\Users\cerrahi1.doktor\Downloads\AtikAnaliz-master\Atik-Analiz.html", $html, [System.Text.Encoding]::UTF8)
[System.IO.File]::WriteAllText("c:\Users\cerrahi1.doktor\Downloads\AtikAnaliz-master\index.html", $html, [System.Text.Encoding]::UTF8)
