using System;
using System.Drawing;
using System.IO;
using System.Windows.Forms;

// A tiny test app for replays: a field, a month field, Save (writes a file and says so), Delete note.
public class TestNotes : Form
{
    TextBox body = new TextBox();
    TextBox month = new TextBox();
    Label status = new Label();
    public TestNotes(string outFile)
    {
        Text = "Titan Test Notes";
        ClientSize = new Size(520, 260);
        Label l1 = new Label(); l1.Text = "Text"; l1.SetBounds(10, 14, 60, 20);
        body.Name = "body"; body.AccessibleName = "Text"; body.SetBounds(80, 10, 420, 24);
        Label l2 = new Label(); l2.Text = "Month"; l2.SetBounds(10, 48, 60, 20);
        month.Name = "month"; month.AccessibleName = "Month"; month.SetBounds(80, 44, 420, 24);
        Button save = new Button(); save.Name = "save"; save.Text = "Save"; save.SetBounds(80, 84, 100, 30);
        Button del = new Button(); del.Name = "delete"; del.Text = "Delete note"; del.SetBounds(200, 84, 120, 30);
        status.Name = "status"; status.Text = "Nothing saved"; status.SetBounds(10, 130, 500, 24);
        save.Click += delegate {
            status.Text = "Saved: " + month.Text + " | " + body.Text;
            if (outFile != null) File.WriteAllText(outFile, month.Text + "|" + body.Text);
        };
        del.Click += delegate {
            body.Text = ""; status.Text = "Deleted";
            if (outFile != null) File.WriteAllText(outFile, "DELETED");
        };
        Controls.AddRange(new Control[] { l1, body, l2, month, save, del, status });
    }
    [STAThread]
    public static void Main(string[] args)
    {
        Application.EnableVisualStyles();
        Application.Run(new TestNotes(args.Length > 0 ? args[0] : null));
    }
}
