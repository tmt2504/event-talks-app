import os
import re
import time
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
from flask import Flask, jsonify, render_template, request
import requests

app = Flask(__name__)

# Feed URL
FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# Simple in-memory cache
cache = {
    "data": None,
    "last_fetched": 0,
    "cache_duration": 300  # 5 minutes in seconds
}

def parse_xml_feed(xml_content):
    """
    Parses the Atom XML feed content, breaks entry HTML descriptions into
    individual release items, and returns them as a structured list.
    """
    # Atom feed XML uses the http://www.w3.org/2005/Atom namespace
    namespaces = {'atom': 'http://www.w3.org/2005/Atom'}
    
    try:
        root = ET.fromstring(xml_content)
    except ET.ParseError as e:
        print(f"XML parsing error: {e}")
        return []
    
    release_notes = []
    
    for entry in root.findall('atom:entry', namespaces):
        # The title contains the release date, e.g., "June 15, 2026"
        date_str = entry.find('atom:title', namespaces).text or "Unknown Date"
        updated_str = entry.find('atom:updated', namespaces).text or ""
        
        # Alternate link containing the web URL for this entry
        link_elem = entry.find('atom:link[@rel="alternate"]', namespaces)
        link = link_elem.attrib.get('href') if link_elem is not None else ""
        
        # HTML content
        content_elem = entry.find('atom:content', namespaces)
        if content_elem is None:
            continue
            
        content_html = content_elem.text or ""
        
        # Parse content HTML to split multi-update days into individual updates
        soup = BeautifulSoup(content_html, 'html.parser')
        h3_headers = soup.find_all('h3')
        
        # If there are no <h3> tags, parse the entire content block as one general note
        if not h3_headers:
            text_content = soup.get_text().strip()
            # Clean up whitespace
            text_content = re.sub(r'\s+', ' ', text_content)
            release_notes.append({
                'date': date_str,
                'updated': updated_str,
                'type': 'General',
                'html': content_html,
                'text': text_content,
                'link': link
            })
            continue
            
        # If there are <h3> tags, split items based on them
        for h3 in h3_headers:
            update_type = h3.get_text().strip()
            
            # Retrieve all siblings following this <h3> until the next <h3>
            sibling_elements = []
            sibling_texts = []
            curr = h3.next_sibling
            
            while curr and curr.name != 'h3':
                # Skip comments or generic whitespace strings
                if curr.name or (isinstance(curr, str) and curr.strip()):
                    sibling_elements.append(str(curr))
                    # Extract raw text for Twitter shares
                    if curr.name:
                        sibling_texts.append(curr.get_text())
                    else:
                        sibling_texts.append(str(curr))
                curr = curr.next_sibling
                
            item_html = "".join(sibling_elements).strip()
            item_text = " ".join(sibling_texts).strip()
            item_text = re.sub(r'\s+', ' ', item_text) # Normalize whitespace
            
            release_notes.append({
                'date': date_str,
                'updated': updated_str,
                'type': update_type,
                'html': item_html,
                'text': item_text,
                'link': link
            })
            
    return release_notes

def get_release_notes(force_refresh=False):
    """
    Retrieves release notes, utilizing an in-memory cache unless forced to refresh.
    """
    current_time = time.time()
    
    # Check cache validity
    if not force_refresh and cache["data"] is not None:
        if current_time - cache["last_fetched"] < cache["cache_duration"]:
            return cache["data"], False # Returned cached data, not refreshed
            
    # Fetch from source
    try:
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
        }
        response = requests.get(FEED_URL, headers=headers, timeout=10)
        response.raise_for_status()
        
        parsed_notes = parse_xml_feed(response.content)
        
        # Update cache
        cache["data"] = parsed_notes
        cache["last_fetched"] = current_time
        return parsed_notes, True
        
    except Exception as e:
        print(f"Error fetching feed: {e}")
        # If fetch fails but we have stale cache, return it
        if cache["data"] is not None:
            return cache["data"], False
        raise e

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def api_release_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    try:
        notes, refreshed = get_release_notes(force_refresh)
        return jsonify({
            'success': True,
            'count': len(notes),
            'refreshed': refreshed,
            'last_updated': time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(cache["last_fetched"])),
            'data': notes
        })
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500

if __name__ == '__main__':
    app.run(debug=True, host='127.0.0.1', port=5000)
