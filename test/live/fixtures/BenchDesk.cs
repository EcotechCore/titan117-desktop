using System;
using System.Drawing;
using System.IO;
using System.Windows.Forms;

// The test app for the computer-use benchmark (test/live/computer-bench.live.ts): fields,
// a drop-down, a tick box, a long list and a second window, so a task can be short, need
// a look, need scrolling or cross a screen change. What a task ends in is written to a
// file, which is how the benchmark checks the result.
//
//   BenchDesk.exe <result file> [--front]
//
// Without --front the window opens without taking the keyboard, as an app the user isn't
// using; with it the app is in front, as one the user is working in.
public class BenchDesk : Form
{
    readonly string outFile;
    readonly bool front;
    TextBox name = new TextBox();
    ComboBox month = new ComboBox();
    CheckBox paid = new CheckBox();
    TextBox notes = new TextBox();
    ListBox customers = new ListBox();
    Label status = new Label();

    protected override bool ShowWithoutActivation { get { return !front; } }

    void Result(string line)
    {
        status.Text = "Last: " + line;
        if (outFile != null) File.WriteAllText(outFile, line);
    }

    public BenchDesk(string outFile, bool front)
    {
        this.outFile = outFile;
        this.front = front;
        Text = "Titan Bench Desk";
        ClientSize = new Size(640, 420);
        StartPosition = FormStartPosition.Manual;
        Location = new Point(120, 120);

        Label l1 = new Label(); l1.Text = "Name"; l1.SetBounds(10, 14, 60, 20);
        name.Name = "name"; name.AccessibleName = "Name"; name.SetBounds(80, 10, 240, 24);

        Label l2 = new Label(); l2.Text = "Month"; l2.SetBounds(10, 48, 60, 20);
        month.Name = "month"; month.AccessibleName = "Month"; month.SetBounds(80, 44, 240, 24);
        month.DropDownStyle = ComboBoxStyle.DropDownList;
        month.Items.AddRange(new object[] {
            "January", "February", "March", "April", "May", "June",
            "July", "August", "September", "October", "November", "December" });

        paid.Name = "paid"; paid.Text = "Paid"; paid.SetBounds(80, 78, 100, 24);

        Label l3 = new Label(); l3.Text = "Notes"; l3.SetBounds(10, 112, 60, 20);
        notes.Name = "notes"; notes.AccessibleName = "Notes"; notes.SetBounds(80, 108, 240, 24);

        Button save = new Button(); save.Name = "save"; save.Text = "Save"; save.SetBounds(80, 146, 100, 30);
        Button entry = new Button(); entry.Name = "entry"; entry.Text = "New entry..."; entry.SetBounds(190, 146, 130, 30);

        Label l4 = new Label(); l4.Text = "Customers"; l4.SetBounds(340, 14, 100, 20);
        customers.Name = "customers"; customers.AccessibleName = "Customers"; customers.SetBounds(340, 38, 280, 290);
        for (int i = 1; i <= 120; i++) customers.Items.Add("Customer " + i.ToString("000"));
        Button open = new Button(); open.Name = "open"; open.Text = "Open customer"; open.SetBounds(340, 336, 140, 30);

        status.Name = "status"; status.AccessibleName = "Status";
        status.Text = "Ready: 42 invoices waiting"; status.SetBounds(10, 384, 620, 24);

        save.Click += delegate {
            Result("save|" + name.Text + "|" + month.Text + "|" + (paid.Checked ? "yes" : "no") + "|" + notes.Text);
        };
        open.Click += delegate {
            Result("open|" + (customers.SelectedItem == null ? "" : customers.SelectedItem.ToString()));
        };
        entry.Click += delegate {
            // A second window that holds the first one back until it is answered, as most
            // dialogs in desktop apps do.
            using (Form d = new Form())
            {
                d.Text = "New entry";
                d.ClientSize = new Size(360, 150);
                d.StartPosition = FormStartPosition.CenterParent;
                d.FormBorderStyle = FormBorderStyle.FixedDialog;
                d.MinimizeBox = false; d.MaximizeBox = false;
                Label t = new Label(); t.Text = "Title"; t.SetBounds(10, 14, 60, 20);
                TextBox title = new TextBox(); title.Name = "title"; title.AccessibleName = "Title"; title.SetBounds(80, 10, 260, 24);
                Label a = new Label(); a.Text = "Amount"; a.SetBounds(10, 48, 60, 20);
                TextBox amount = new TextBox(); amount.Name = "amount"; amount.AccessibleName = "Amount"; amount.SetBounds(80, 44, 260, 24);
                Button ok = new Button(); ok.Name = "ok"; ok.Text = "OK"; ok.SetBounds(160, 100, 80, 30);
                Button cancel = new Button(); cancel.Name = "cancel"; cancel.Text = "Cancel"; cancel.SetBounds(250, 100, 90, 30);
                ok.DialogResult = DialogResult.OK; cancel.DialogResult = DialogResult.Cancel;
                d.Controls.AddRange(new Control[] { t, title, a, amount, ok, cancel });
                if (d.ShowDialog(this) == DialogResult.OK) Result("entry|" + title.Text + "|" + amount.Text);
            }
        };

        Controls.AddRange(new Control[] { l1, name, l2, month, paid, l3, notes, save, entry, l4, customers, open, status });
    }

    [STAThread]
    public static void Main(string[] args)
    {
        Application.EnableVisualStyles();
        string file = null; bool front = false;
        foreach (string a in args) { if (a == "--front") front = true; else file = a; }
        Application.Run(new BenchDesk(file, front));
    }
}
