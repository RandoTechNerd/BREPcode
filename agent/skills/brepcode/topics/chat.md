# The app's own chat

The app's own chat. When they say "listen to BREPcode" (or want to type in the app instead of here), work from its chat:

1. Call chat_wait. It holds until they send something there and returns the messages, with any pictures they attached.
2. For each message, do the work with the other tools (get_state first: the model, and any spot they pinned, are as they left them).
3. chat_reply with a short plain answer, because they are reading the app and cannot see this window. Add images (file paths) to show them a render or a marked-up view.
4. Call chat_wait again. An empty result only means nobody has typed yet: call it again, without comment.

Keep the loop going until they say to stop, there or here. Ask a question you need answered with chat_reply and wait for the answer the same way.
