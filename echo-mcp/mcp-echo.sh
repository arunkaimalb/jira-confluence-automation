#!/usr/bin/env bash
# Minimal MCP server over stdio (newline-delimited JSON-RPC).
# Tools: echo, get_time, calculate. Works with macOS's default Bash 3.2.

set -u

# ---------- helpers ----------
send() { printf '%s\n' "$1"; }

result_msg() { send "{\"jsonrpc\":\"2.0\",\"id\":$1,\"result\":$2}"; }

error_msg() { send "{\"jsonrpc\":\"2.0\",\"id\":$1,\"error\":{\"code\":$2,\"message\":\"$3\"}}"; }

# $1=id  $2=text (already JSON-escaped)  $3=isError (true/false)
tool_text() {
  result_msg "$1" "{\"content\":[{\"type\":\"text\",\"text\":\"$2\"}],\"isError\":$3}"
}

# ---------- regexes ----------
RE_METHOD='"method"[[:space:]]*:[[:space:]]*"([^"]*)"'
RE_ID='"id"[[:space:]]*:[[:space:]]*("([^"\\]|\\.)*"|-?[0-9]+)'
RE_PV='"protocolVersion"[[:space:]]*:[[:space:]]*"([^"]*)"'
RE_NAME='"name"[[:space:]]*:[[:space:]]*"([^"]*)"'
RE_TEXT='"text"[[:space:]]*:[[:space:]]*"(([^"\\]|\\.)*)"'
RE_OP='"operation"[[:space:]]*:[[:space:]]*"([^"]*)"'
RE_A='"a"[[:space:]]*:[[:space:]]*(-?[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]+)?)'
RE_B='"b"[[:space:]]*:[[:space:]]*(-?[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]+)?)'

# ---------- tool definitions ----------
TOOLS='{"tools":[
{"name":"echo","description":"Returns the text you send","inputSchema":{"type":"object","properties":{"text":{"type":"string","description":"Text to echo back"}},"required":["text"]}},
{"name":"get_time","description":"Returns the current timestamp (UTC, ISO 8601)","inputSchema":{"type":"object","properties":{}}},
{"name":"calculate","description":"Performs arithmetic on two numbers","inputSchema":{"type":"object","properties":{"operation":{"type":"string","enum":["add","subtract","multiply","divide"],"description":"Operation to perform"},"a":{"type":"number"},"b":{"type":"number"}},"required":["operation","a","b"]}}
]}'
TOOLS=$(printf '%s' "$TOOLS" | tr -d '\n')

# ---------- tool handlers ----------
handle_call() {
  local id="$1" line="$2" tool="" text op a b res

  [[ $line =~ $RE_NAME ]] && tool="${BASH_REMATCH[1]}"

  case "$tool" in
    echo)
      if [[ $line =~ $RE_TEXT ]]; then
        tool_text "$id" "${BASH_REMATCH[1]}" false   # already JSON-escaped, pass through
      else
        tool_text "$id" "Missing required argument: text" true
      fi
      ;;
    get_time)
      tool_text "$id" "$(date -u +"%Y-%m-%dT%H:%M:%SZ")" false
      ;;
    calculate)
      [[ $line =~ $RE_OP ]] && op="${BASH_REMATCH[1]}" || op=""
      [[ $line =~ $RE_A  ]] && a="${BASH_REMATCH[1]}"  || a=""
      [[ $line =~ $RE_B  ]] && b="${BASH_REMATCH[1]}"  || b=""
      if [[ -z $op || -z $a || -z $b ]]; then
        tool_text "$id" "Required: operation, a, b" true; return
      fi
      case "$op" in
        add)      res=$(awk -v a="$a" -v b="$b" 'BEGIN{printf "%.10g", a+b}') ;;
        subtract) res=$(awk -v a="$a" -v b="$b" 'BEGIN{printf "%.10g", a-b}') ;;
        multiply) res=$(awk -v a="$a" -v b="$b" 'BEGIN{printf "%.10g", a*b}') ;;
        divide)
          if awk -v b="$b" 'BEGIN{exit !(b==0)}'; then
            tool_text "$id" "Division by zero" true; return
          fi
          res=$(awk -v a="$a" -v b="$b" 'BEGIN{printf "%.10g", a/b}') ;;
        *) tool_text "$id" "Unknown operation: $op" true; return ;;
      esac
      tool_text "$id" "$res" false
      ;;
    *)
      error_msg "$id" -32602 "Unknown tool: $tool"
      ;;
  esac
}

# ---------- main loop ----------
while IFS= read -r line || [[ -n $line ]]; do
  [[ -z $line ]] && continue
  method=""; id=""
  [[ $line =~ $RE_METHOD ]] && method="${BASH_REMATCH[1]}"
  [[ $line =~ $RE_ID ]] && id="${BASH_REMATCH[1]}"

  case "$method" in
    initialize)
      pv="2024-11-05"
      [[ $line =~ $RE_PV ]] && pv="${BASH_REMATCH[1]}"
      result_msg "$id" "{\"protocolVersion\":\"$pv\",\"capabilities\":{\"tools\":{}},\"serverInfo\":{\"name\":\"echo-mcp-bash\",\"version\":\"1.0.0\"}}"
      ;;
    ping)       result_msg "$id" '{}' ;;
    tools/list) result_msg "$id" "$TOOLS" ;;
    tools/call) handle_call "$id" "$line" ;;
    notifications/*|"") ;;   # notifications get no response
    *) [[ -n $id ]] && error_msg "$id" -32601 "Method not found: $method" ;;
  esac
done