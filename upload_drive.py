import os
from google.auth.transport.requests import Request
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from googleapiclient.discovery import build
from googleapiclient.errors import HttpError
from googleapiclient.http import MediaFileUpload

# Scopes required to upload files (drive.file scope permits uploading and accessing files created by this app)
SCOPES = ['https://www.googleapis.com/auth/drive.file']

def get_credentials():
    """Gets valid user credentials from storage or runs the OAuth flow."""
    creds = None
    # The file token.json stores the user's access and refresh tokens, and is
    # created automatically when the authorization flow completes for the first time.
    if os.path.exists('token.json'):
        creds = Credentials.from_authorized_user_file('token.json', SCOPES)
        
    # If there are no (valid) credentials available, let the user log in.
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
        else:
            if not os.path.exists('credentials.json'):
                raise FileNotFoundError(
                    "credentials.json not found! Please download it from Google Cloud Console "
                    "-> APIs & Services -> Credentials -> OAuth 2.0 Client IDs, and save it in this directory."
                )
            flow = InstalledAppFlow.from_client_secrets_file('credentials.json', SCOPES)
            creds = flow.run_local_server(port=0)
        # Save the credentials for the next run
        with open('token.json', 'w') as token:
            token.write(creds.to_json())
            
    return creds

def upload_file_to_drive(file_path, drive_file_name=None, mimetype=None):
    """Uploads a local file to Google Drive.
    
    Args:
        file_path (str): Path to the local file to upload.
        drive_file_name (str): Optional. Name of the file in Google Drive. Defaults to the local file name.
        mimetype (str): Optional. MIME type of the file. If not specified, Google Drive will guess it.
    """
    if not os.path.exists(file_path):
        print(f"Error: Local file '{file_path}' does not exist.")
        return None

    if not drive_file_name:
        drive_file_name = os.path.basename(file_path)

    try:
        # Authenticate and get the Drive service
        creds = get_credentials()
        service = build('drive', 'v3', credentials=creds)

        # File metadata (name and parent folder can be set here)
        file_metadata = {'name': drive_file_name}
        
        # Prepare the media for upload
        media = MediaFileUpload(file_path, mimetype=mimetype, resumable=True)

        # Perform the upload
        print(f"Uploading '{file_path}' to Google Drive...")
        uploaded_file = service.files().create(
            body=file_metadata,
            media_body=media,
            fields='id, name'
        ).execute()

        print(f"Success! Uploaded File Name: {uploaded_file.get('name')}")
        print(f"Google Drive File ID: {uploaded_file.get('id')}")
        return uploaded_file.get('id')

    except HttpError as error:
        print(f"An API error occurred: {error}")
        return None
    except Exception as e:
        print(f"An error occurred: {e}")
        return None

if __name__ == '__main__':
    # Usage Example:
    # 1. Download your credentials.json file from the Cloud Console and place it in the same directory.
    # 2. Run: pip install google-api-python-client google-auth-httplib2 google-auth-oauthlib
    # 3. Call upload_file_to_drive with your file path:
    
    # Create a dummy test file to upload
    test_file = "sample_drive_upload.txt"
    with open(test_file, "w") as f:
        f.write("Hello from the Google Workspace and Python integration script!")
        
    try:
        upload_file_to_drive(test_file)
    finally:
        # Clean up the local test file
        if os.path.exists(test_file):
            os.remove(test_file)
