import http.server, os; os.chdir(os.path.join(os.path.dirname(__file__), "docs")); http.server.test(HandlerClass=http.server.SimpleHTTPRequestHandler, bind="127.0.0.1", port=8111)
